"use client";

import { getLogsChunked, txUrl } from "@aevum-kit/aevum";
import Link from "next/link";
import { useEffect, useState } from "react";
import { createPublicClient, http, parseAbiItem, type Address, type Hex } from "viem";
import { DashHeader, DashPage, DashPanel } from "@/components/dash";
import { useNetwork } from "@/lib/network";

type Row = { id: string; name: string; tx: Hex; block: bigint; rail: string };

const ESCROW_EVENTS = [
  parseAbiItem(
    "event AgreementCreated(uint256 indexed agreementId, address indexed buyer, address indexed supplier, uint256 amount, bytes32 paymentRef, bytes32 fingerprint, uint8 kind)",
  ),
  parseAbiItem("event SupplierAccepted(uint256 indexed agreementId, address indexed supplier)"),
  parseAbiItem("event EscrowFunded(uint256 indexed agreementId, address indexed payer, uint256 amount)"),
  parseAbiItem("event PaymentAuthorized(uint256 indexed agreementId, address indexed approver)"),
  parseAbiItem("event PaymentReleased(uint256 indexed agreementId, address indexed recipient, uint256 amount)"),
  parseAbiItem("event AgreementCancelled(uint256 indexed agreementId, address indexed buyer)"),
  parseAbiItem("event RefundIssued(uint256 indexed agreementId, address indexed recipient, uint256 amount)"),
] as const;

const VAULT_EVENTS = [
  parseAbiItem(
    "event PayoutProposed(uint256 indexed payoutId, address indexed org, address indexed payee, uint256 amount, bytes32 paymentRef, uint8 kind)",
  ),
  parseAbiItem("event PayoutAuthorized(uint256 indexed payoutId, address indexed approver)"),
  parseAbiItem("event PayoutExecuted(uint256 indexed payoutId, address indexed payee, uint256 amount)"),
] as const;

const BATCH_EVENTS = [
  parseAbiItem(
    "event RunCreated(uint256 indexed runId, address indexed org, bytes32 merkleRoot, uint256 totalAmount, uint256 recipientCount, bytes32 paymentRef)",
  ),
  parseAbiItem("event RunAuthorized(uint256 indexed runId, address indexed approver)"),
  parseAbiItem("event Claimed(uint256 indexed runId, address indexed account, uint256 amount)"),
] as const;

const DIST_EVENTS = [
  parseAbiItem(
    "event CampaignCreated(uint256 indexed campaignId, address indexed creator, address indexed token, bytes32 merkleRoot, uint256 totalAmount, uint64 startTime, uint64 endTime, bytes32 campaignRef)",
  ),
  parseAbiItem("event CampaignFunded(uint256 indexed campaignId, uint256 amount)"),
  parseAbiItem("event Claimed(uint256 indexed campaignId, address indexed account, uint256 amount)"),
  parseAbiItem("event Clawback(uint256 indexed campaignId, address indexed to, uint256 amount)"),
] as const;

async function collect(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: any,
  address: Address,
  events: readonly { name: string }[],
  from: bigint,
  latest: bigint,
  rail: string,
  idKey: string,
): Promise<Row[]> {
  const collected: Row[] = [];
  for (const event of events) {
    const logs = (await getLogsChunked(client, {
      address,
      event: event as never,
      fromBlock: from,
      toBlock: latest,
    })) as Array<{ args?: Record<string, unknown>; transactionHash?: Hex; blockNumber?: bigint }>;
    for (const l of logs) {
      const args = l.args ?? {};
      const raw = args[idKey];
      collected.push({
        id: typeof raw === "bigint" ? String(raw) : "?",
        name: event.name,
        tx: (l.transactionHash ?? "0x") as Hex,
        block: l.blockNumber ?? 0n,
        rail,
      });
    }
  }
  return collected;
}

export default function ActivityPage() {
  const { net } = useNetwork();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!net.escrow && !net.vault && !net.batch && !net.distributor) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const client = createPublicClient({ chain: net.chain, transport: http() });
        const latest = await client.getBlockNumber();
        const from = net.deployBlock ?? (latest > 2000n ? latest - 2000n : 0n);
        const parts: Row[] = [];
        if (net.escrow) {
          parts.push(
            ...(await collect(client, net.escrow, ESCROW_EVENTS as never, from, latest, "agreement", "agreementId")),
          );
        }
        if (net.vault) {
          parts.push(...(await collect(client, net.vault, VAULT_EVENTS as never, from, latest, "payout", "payoutId")));
        }
        if (net.batch) {
          parts.push(...(await collect(client, net.batch, BATCH_EVENTS as never, from, latest, "payroll", "runId")));
        }
        if (net.distributor) {
          parts.push(
            ...(await collect(client, net.distributor, DIST_EVENTS as never, from, latest, "distribute", "campaignId")),
          );
        }
        if (cancelled) return;
        parts.sort((a, b) => (a.block === b.block ? 0 : a.block < b.block ? 1 : -1));
        setRows(parts);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load activity");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [net]);

  return (
    <DashPage>
      <DashHeader
        eyebrow="Activity"
        title="On-chain audit"
        lead="Live event feed across agreements, payouts, payroll, and distributions."
      />
      <DashPanel title="Recent events">
        {!net.escrow && (
          <div className="dash-panel-body">
            <div className="callout warn">Set contract addresses in env to load activity.</div>
          </div>
        )}
        {loading && <div className="dash-empty">Loading…</div>}
        {error && (
          <div className="dash-panel-body">
            <div className="callout bad">{error}</div>
          </div>
        )}
        {!loading && !error && !rows.length && <div className="dash-empty">No events in range yet.</div>}
        <div className="list">
          {rows.map((r) => (
            <div className="list-item" key={`${r.tx}-${r.name}-${r.id}`}>
              <div className="stack">
                <strong>
                  {r.rail} · {r.name}
                  {r.id !== "?" && r.rail === "agreement" ? (
                    <>
                      {" · "}
                      <Link href={`/app/payments/${r.id}`}>#{r.id}</Link>
                    </>
                  ) : r.id !== "?" ? (
                    <> · #{r.id}</>
                  ) : null}
                </strong>
                <span className="meta">block {r.block.toString()}</span>
              </div>
              {net.hasExplorer ? (
                <a className="tx-link" href={txUrl(r.tx)} target="_blank" rel="noreferrer">
                  {r.tx.slice(0, 10)}…
                </a>
              ) : (
                <span className="tx-link">{r.tx.slice(0, 10)}…</span>
              )}
            </div>
          ))}
        </div>
      </DashPanel>
    </DashPage>
  );
}
