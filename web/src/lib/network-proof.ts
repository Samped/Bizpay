import { defaultNetwork } from "@/lib/env";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type NetworkProofMetrics = {
  entities: number;
  agreements: number;
  payroll: number;
  payouts: number;
  campaigns: number;
};

const SIG = {
  nextAgreementId: "0xc9b99dab",
  nextPayoutId: "0xf3f9d848",
  nextRunId: "0xcd2d944f",
  nextCampaignId: "0x7903a756",
} as const;

const TOPIC = {
  agreementCreated: "0x4aa599c56ecfa9d9cd29aa20e9912199518a044ffc6dc9d69da6dd29d5d22aec",
  deposited: "0x8752a472e571a816aea92eec8dae9baf628e840f4929fbcc2d155e6233ff68a7",
  campaignCreated: "0xd9522ea99370c0f9e60cbb613475373b5de3008115403de680bf8f2a434fb9ae",
} as const;

const LOG_STEP = 1000n;
const CACHE_TTL_MS = 60_000;

let metricsCache: { at: number; value: NetworkProofMetrics } | null = null;

async function rpc(method: string, params: unknown[]): Promise<unknown> {
  const rpcUrl = defaultNetwork.chain.rpcUrls.default.http[0];
  if (!rpcUrl) throw new Error("missing rpc");
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });

  // Prefer fetch (works on Vercel). Fall back to curl -4 for local Node quirks.
  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) throw new Error(`rpc http ${res.status}`);
    const json = (await res.json()) as { result?: unknown; error?: { message?: string } };
    if (json.error) throw new Error(json.error.message || "rpc error");
    return json.result;
  } catch (fetchErr) {
    try {
      const { stdout } = await execFileAsync(
        "curl",
        [
          "-4",
          "-sS",
          "-m",
          "12",
          rpcUrl,
          "-H",
          "content-type: application/json",
          "--data-binary",
          body,
        ],
        { maxBuffer: 4 * 1024 * 1024 },
      );
      const json = JSON.parse(stdout) as { result?: unknown; error?: { message?: string } };
      if (json.error) throw new Error(json.error.message || "rpc error");
      return json.result;
    } catch (curlErr) {
      throw fetchErr instanceof Error ? fetchErr : curlErr;
    }
  }
}

async function nextCount(to: string | undefined, data: string): Promise<number> {
  if (!to) return 0;
  const result = (await rpc("eth_call", [{ to, data }, "latest"])) as string;
  const nextId = Number(BigInt(result));
  return nextId > 1 ? nextId - 1 : 0;
}

function topicAddress(topic: string | undefined): string | null {
  if (!topic || topic.length !== 66) return null;
  if (!topic.startsWith("0x000000000000000000000000")) return null;
  return `0x${topic.slice(26).toLowerCase()}`;
}

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const i = cursor++;
      out[i] = await fn(items[i]!);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, () => worker()),
  );
  return out;
}

type LogScan = { address: string; topic0: string; indexes: number[] };

async function collectUniqueAddresses(scans: LogScan[]): Promise<Set<string>> {
  const net = defaultNetwork;
  const latest = BigInt((await rpc("eth_blockNumber", [])) as string);
  const from = net.deployBlock ?? (latest > 5000n ? latest - 5000n : 0n);
  const ranges: Array<{ start: bigint; stop: bigint }> = [];
  for (let start = from; start <= latest; start += LOG_STEP) {
    const stop = start + LOG_STEP - 1n > latest ? latest : start + LOG_STEP - 1n;
    ranges.push({ start, stop });
  }

  const jobs = scans.flatMap((scan) => ranges.map((range) => ({ scan, range })));
  const found = new Set<string>();

  await mapPool(jobs, 8, async ({ scan, range }) => {
    const logs = (await rpc("eth_getLogs", [
      {
        address: scan.address,
        fromBlock: `0x${range.start.toString(16)}`,
        toBlock: `0x${range.stop.toString(16)}`,
        topics: [scan.topic0],
      },
    ])) as Array<{ topics?: string[] }>;
    for (const log of logs) {
      const topics = log.topics || [];
      for (const idx of scan.indexes) {
        const addr = topicAddress(topics[idx]);
        if (addr) found.add(addr);
      }
    }
  });

  return found;
}

/** Unique buyers/suppliers/orgs/creators that have touched Bizpay rails. */
async function countEntities(): Promise<number> {
  const net = defaultNetwork;
  // AgreementCreated (buyer+supplier) is enough for unique counterparties and
  // stays within serverless time budgets; vault/campaign orgs are additive.
  const primary: LogScan[] = [];
  if (net.escrow) {
    primary.push({
      address: net.escrow,
      topic0: TOPIC.agreementCreated,
      indexes: [2, 3],
    });
  }
  const found = primary.length ? await collectUniqueAddresses(primary) : new Set<string>();

  try {
    const extras: LogScan[] = [];
    if (net.vault) extras.push({ address: net.vault, topic0: TOPIC.deposited, indexes: [1] });
    if (net.distributor) {
      extras.push({ address: net.distributor, topic0: TOPIC.campaignCreated, indexes: [2] });
    }
    if (extras.length) {
      for (const a of await collectUniqueAddresses(extras)) found.add(a);
    }
  } catch (e) {
    console.error("[network-proof:entities-extra]", e);
  }

  return found.size;
}

export async function getNetworkProofMetrics(): Promise<NetworkProofMetrics | null> {
  if (metricsCache && Date.now() - metricsCache.at < CACHE_TTL_MS) {
    return metricsCache.value;
  }

  const net = defaultNetwork;
  if (!net.escrow && !net.vault && !net.batch && !net.distributor) return null;

  try {
    const [agreements, payouts, payroll, campaigns] = await Promise.all([
      nextCount(net.escrow, SIG.nextAgreementId),
      nextCount(net.vault, SIG.nextPayoutId),
      nextCount(net.batch, SIG.nextRunId),
      nextCount(net.distributor, SIG.nextCampaignId),
    ]);

    // Bound entity log scan so homepage/API stay responsive; client recounts as backup.
    let entities = 0;
    try {
      entities = await Promise.race([
        countEntities(),
        new Promise<number>((resolve) => {
          setTimeout(() => resolve(0), 12_000);
        }),
      ]);
    } catch (e) {
      console.error("[network-proof:entities]", e);
    }

    const active = agreements + payouts + payroll + campaigns;
    const value: NetworkProofMetrics = {
      entities: entities > 0 ? entities : active > 0 ? 1 : 0,
      agreements,
      payouts,
      payroll,
      campaigns,
    };
    metricsCache = { at: Date.now(), value };
    return value;
  } catch (e) {
    console.error("[network-proof]", e);
    return null;
  }
}
