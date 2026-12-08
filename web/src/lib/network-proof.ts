import { defaultNetwork } from "@/lib/env";
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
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

const CACHE_TTL_MS = 60_000;
const ENTITY_CACHE = path.join(process.cwd(), ".cache", "network-entities.json");

let metricsCache: { at: number; value: NetworkProofMetrics } | null = null;

async function rpc(method: string, params: unknown[]): Promise<unknown> {
  const rpcUrl = defaultNetwork.chain.rpcUrls.default.http[0];
  if (!rpcUrl) throw new Error("missing rpc");
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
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
        { maxBuffer: 2 * 1024 * 1024 },
      );
      const json = JSON.parse(stdout) as { result?: unknown; error?: { message?: string } };
      if (json.error) throw new Error(json.error.message || "rpc error");
      return json.result;
    } catch (e) {
      lastError = e;
      await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("rpc failed");
}

async function nextCount(to: string | undefined, data: string): Promise<number> {
  if (!to) return 0;
  const result = (await rpc("eth_call", [{ to, data }, "latest"])) as string;
  const nextId = Number(BigInt(result));
  return nextId > 1 ? nextId - 1 : 0;
}

async function readEntityCache(): Promise<number | null> {
  try {
    const raw = await fs.readFile(ENTITY_CACHE, "utf8");
    const parsed = JSON.parse(raw) as { entities?: number; at?: number };
    if (typeof parsed.entities === "number" && parsed.entities >= 0) return parsed.entities;
  } catch {
    /* miss */
  }
  return null;
}

async function writeEntityCache(entities: number) {
  try {
    await fs.mkdir(path.dirname(ENTITY_CACHE), { recursive: true });
    await fs.writeFile(
      ENTITY_CACHE,
      JSON.stringify({ entities, at: Date.now() }),
      "utf8",
    );
  } catch (e) {
    console.error("[network-proof:cache-write]", e);
  }
}

/** Unique wallets via scripts/count-entities.py (buyer/supplier/org/creator). */
async function countEntitiesFresh(): Promise<number> {
  const script = path.join(process.cwd(), "scripts/count-entities.py");
  const env = {
    ...process.env,
    AEVUM_RPC: defaultNetwork.chain.rpcUrls.default.http[0] || "",
    AEVUM_DEPLOY_BLOCK: (defaultNetwork.deployBlock ?? 0n).toString(),
    NEXT_PUBLIC_ESCROW_AEVUM: defaultNetwork.escrow || "",
    NEXT_PUBLIC_VAULT_AEVUM: defaultNetwork.vault || "",
    NEXT_PUBLIC_DISTRIBUTOR_AEVUM: defaultNetwork.distributor || "",
  };
  const { stdout } = await execFileAsync("python3", [script], {
    env,
    timeout: 60_000,
    maxBuffer: 1024 * 1024,
  });
  const n = Number.parseInt(stdout.trim(), 10);
  if (!Number.isFinite(n) || n < 0) throw new Error(`bad entity count: ${stdout}`);
  await writeEntityCache(n);
  return n;
}

export async function getNetworkProofMetrics(): Promise<NetworkProofMetrics | null> {
  if (metricsCache && Date.now() - metricsCache.at < CACHE_TTL_MS) {
    return metricsCache.value;
  }

  const net = defaultNetwork;
  if (!net.escrow && !net.vault && !net.batch && !net.distributor) return null;

  try {
    const [agreements, payouts, payroll, campaigns, cachedEntities] = await Promise.all([
      nextCount(net.escrow, SIG.nextAgreementId),
      nextCount(net.vault, SIG.nextPayoutId),
      nextCount(net.batch, SIG.nextRunId),
      nextCount(net.distributor, SIG.nextCampaignId),
      readEntityCache(),
    ]);

    // Refresh entity scan in the background; don't block the board on log fan-out.
    void countEntitiesFresh().catch((e) => console.error("[network-proof:entities]", e));

    const active = agreements + payouts + payroll + campaigns;
    const value: NetworkProofMetrics = {
      entities: cachedEntities != null ? cachedEntities : active > 0 ? 1 : 0,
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
