"use client";

import { useEffect, useState } from "react";
import { NetworkProof } from "@/components/NetworkProof";
import type { NetworkProofMetrics } from "@/lib/network-proof";

type Props = {
  href?: string;
  className?: string;
  initial?: NetworkProofMetrics | null;
};

const RPC = "https://rpc-test.qday.info";
const DEPLOY = 5128959n;
const ESCROW = "0x0E19A81F3bBA510D4a979aA28F6914d5a7032918";
const VAULT = "0xc3Ad051cd8c68F3a21068e51755307dcAa303de1";
const DISTRIBUTOR = "0xE574A3E17C7Cde6487787F532d551BDa36F05ef7";
const TOPIC_AGREEMENT = "0x4aa599c56ecfa9d9cd29aa20e9912199518a044ffc6dc9d69da6dd29d5d22aec";
const TOPIC_DEPOSITED = "0x8752a472e571a816aea92eec8dae9baf628e840f4929fbcc2d155e6233ff68a7";
const TOPIC_CAMPAIGN = "0xd9522ea99370c0f9e60cbb613475373b5de3008115403de680bf8f2a434fb9ae";
const LOG_STEP = 1000n;

async function rpc(method: string, params: unknown[]): Promise<unknown> {
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`rpc ${res.status}`);
  const json = (await res.json()) as { result?: unknown; error?: { message?: string } };
  if (json.error) throw new Error(json.error.message || "rpc error");
  return json.result;
}

function topicAddress(topic: string | undefined): string | null {
  if (!topic || topic.length !== 66) return null;
  if (!topic.startsWith("0x000000000000000000000000")) return null;
  return `0x${topic.slice(26).toLowerCase()}`;
}

async function collect(
  address: string,
  topic0: string,
  indexes: number[],
  latest: bigint,
  wallets: Set<string>,
) {
  for (let start = DEPLOY; start <= latest; start += LOG_STEP) {
    const stop = start + LOG_STEP - 1n > latest ? latest : start + LOG_STEP - 1n;
    const logs = (await rpc("eth_getLogs", [
      {
        address,
        fromBlock: `0x${start.toString(16)}`,
        toBlock: `0x${stop.toString(16)}`,
        topics: [topic0],
      },
    ])) as Array<{ topics?: string[] }>;
    for (const log of logs) {
      const topics = log.topics || [];
      for (const idx of indexes) {
        const addr = topicAddress(topics[idx]);
        if (addr) wallets.add(addr);
      }
    }
  }
}

/** Unique interacting wallets = businesses & entities. */
async function countEntitiesInBrowser(): Promise<number> {
  const latest = BigInt((await rpc("eth_blockNumber", [])) as string);
  const wallets = new Set<string>();
  // Agreement counterparties are the fastest complete signal for unique entities.
  await collect(ESCROW, TOPIC_AGREEMENT, [2, 3], latest, wallets);
  try {
    await collect(VAULT, TOPIC_DEPOSITED, [1], latest, wallets);
    await collect(DISTRIBUTOR, TOPIC_CAMPAIGN, [2], latest, wallets);
  } catch {
    /* extras optional */
  }
  return wallets.size;
}

export function NetworkProofClient({ href = "/app/activity", className, initial = null }: Props) {
  const [metrics, setMetrics] = useState<NetworkProofMetrics | null>(initial);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/network-stats", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as NetworkProofMetrics;
          if (!cancelled && typeof data.entities === "number") setMetrics(data);
        }
      } catch (e) {
        console.error("[network-proof:api]", e);
      }

      try {
        const entities = await countEntitiesInBrowser();
        if (cancelled || entities <= 0) return;
        // Never let a stale SSR fallback (1) overwrite a real unique-wallet count.
        setMetrics((prev) => {
          if (!prev) {
            return {
              entities,
              agreements: 0,
              payroll: 0,
              payouts: 0,
              campaigns: 0,
            };
          }
          return { ...prev, entities: Math.max(prev.entities, entities) };
        });
      } catch (e) {
        console.error("[network-proof:entities]", e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!metrics) {
    return (
      <section className={["net-proof", className].filter(Boolean).join(" ")} aria-label="Network">
        <p className="net-proof-kicker">Live network</p>
        <dl>
          {["Businesses & Entities", "Escrow agreements", "Payroll runs", "On-chain actions"].map(
            (label) => (
              <div key={label}>
                <dd>—</dd>
                <dt>{label}</dt>
              </div>
            ),
          )}
        </dl>
      </section>
    );
  }

  return <NetworkProof metrics={metrics} href={href} className={className} />;
}
