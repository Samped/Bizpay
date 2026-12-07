"use client";

import { batchPayoutAbi, BatchRunStatus, erc20Abi, TUSD8_ADDRESS, TUSD8_DECIMALS } from "@aevum-kit/aevum";
import { useMemo, useState } from "react";
import { formatUnits, isAddress, parseUnits, type Address, type Hex } from "viem";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";
import { DashHeader, DashPage, DashPanel } from "@/components/dash";
import { NetworkGate } from "@/components/NetworkGate";
import {
  batchStatusLabel,
  buildMerkleTree,
  generatePaymentRef,
  merkleLeaf,
  paymentRefBytes,
  type RecipientRow,
} from "@/lib/bizpay";
import { buildClaimPack, persistAndDownloadClaimPack } from "@/lib/claim-packs";
import { explain } from "@/lib/errors";
import { useNetwork } from "@/lib/network";
import { wagmiConfig } from "@/lib/wagmi";

function parseCsv(text: string): RecipientRow[] {
  const rows: RecipientRow[] = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || /address/i.test(trimmed)) continue;
    const [addr, amt] = trimmed.split(/[,;\s]+/);
    if (!isAddress(addr)) continue;
    rows.push({ address: addr as Address, amount: amt || "0" });
  }
  return rows;
}

export default function PayrollPage() {
  const { address } = useAccount();
  const { net } = useNetwork();
  const { writeContractAsync, isPending } = useWriteContract();
  const [csv, setCsv] = useState("0x70997970C51812dc3A010C7d01b50e0d17dc79C8,100.00\n");
  const [paymentRef, setPaymentRef] = useState(() => generatePaymentRef("PRL"));
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [lastRun, setLastRun] = useState<bigint | null>(null);
  const [proofs, setProofs] = useState<Hex[][]>([]);
  const [recipients, setRecipients] = useState<RecipientRow[]>([]);

  const preview = useMemo(() => parseCsv(csv), [csv]);

  const { data: ids, refetch } = useReadContract({
    address: net.batch,
    abi: batchPayoutAbi,
    functionName: "runsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.batch && address) },
  });

  async function createRun() {
    if (!net.batch || !address) return;
    setError(null);
    const rows = parseCsv(csv);
    if (!rows.length) {
      setError("Add at least one address,amount row.");
      return;
    }
    try {
      const amounts = rows.map((r) => parseUnits(r.amount, TUSD8_DECIMALS));
      const leaves = rows.map((r, i) => merkleLeaf(r.address, amounts[i]));
      const { root, proofs: p } = buildMerkleTree(leaves);
      const total = amounts.reduce((a, b) => a + b, 0n);
      const ref = paymentRef.trim() || generatePaymentRef("PRL");

      setNote("Creating payroll run…");
      const hash = await writeContractAsync({
        address: net.batch,
        abi: batchPayoutAbi,
        functionName: "createRun",
        args: [root, total, BigInt(rows.length), paymentRefBytes(ref)],
      });
      await waitForTransactionReceipt(wagmiConfig, { hash });

      const { readContract } = await import("wagmi/actions");
      const runIds = (await readContract(wagmiConfig, {
        address: net.batch,
        abi: batchPayoutAbi,
        functionName: "runsOf",
        args: [address],
      })) as readonly bigint[];
      const runId = runIds[runIds.length - 1];

      setNote("Approving + funding…");
      const approveHash = await writeContractAsync({
        address: TUSD8_ADDRESS,
        abi: erc20Abi,
        functionName: "approve",
        args: [net.batch, total],
      });
      await waitForTransactionReceipt(wagmiConfig, { hash: approveHash });
      const fundHash = await writeContractAsync({
        address: net.batch,
        abi: batchPayoutAbi,
        functionName: "fundRun",
        args: [runId],
      });
      await waitForTransactionReceipt(wagmiConfig, { hash: fundHash });

      setNote("Authorizing run…");
      const authHash = await writeContractAsync({
        address: net.batch,
        abi: batchPayoutAbi,
        functionName: "authorizeRun",
        args: [runId],
      });
      await waitForTransactionReceipt(wagmiConfig, { hash: authHash });

      setLastRun(runId);
      setProofs(p);
      setRecipients(rows);
      const pack = buildClaimPack({
        kind: "payroll",
        id: runId,
        chainId: net.chain.id,
        token: TUSD8_ADDRESS,
        recipients: rows,
        proofs: p,
      });
      persistAndDownloadClaimPack(pack);
      setPaymentRef(generatePaymentRef("PRL"));
      setNote(
        `Payroll run #${runId.toString()} authorized — claim pack downloaded. Employees claim from Inbox or below.`,
      );
      await refetch();
    } catch (e) {
      setError(explain(e));
      setNote(null);
    }
  }

  async function claimOne(index: number) {
    if (!net.batch || lastRun == null || !recipients[index] || !address) return;
    setError(null);
    try {
      const row = recipients[index];
      if (row.address.toLowerCase() !== address.toLowerCase()) {
        setError("Connect the employee wallet to claim this allocation.");
        return;
      }
      const amount = parseUnits(row.amount, TUSD8_DECIMALS);
      const hash = await writeContractAsync({
        address: net.batch,
        abi: batchPayoutAbi,
        functionName: "claim",
        args: [lastRun, row.address, amount, proofs[index] || []],
      });
      setNote(`Claiming for ${row.address.slice(0, 8)}…`);
      await waitForTransactionReceipt(wagmiConfig, { hash });
      setNote("Claim confirmed — tUSD8 is in this wallet.");
    } catch (e) {
      setError(explain(e));
      setNote(null);
    }
  }

  const myClaimIndexes = recipients
    .map((r, i) => (address && r.address.toLowerCase() === address.toLowerCase() ? i : -1))
    .filter((i) => i >= 0);

  return (
    <DashPage>
      <DashHeader
        eyebrow="Payroll"
        title="Employee payroll"
        lead="Upload a CSV of wallet,amount → create a merkle batch on-chain → fund → authorize → claim."
      />
      <DashPanel title="Create run">
        <div className="dash-panel-body">
        <NetworkGate>
          {!net.batch ? (
            <div className="callout warn">Batch contract not configured. Set NEXT_PUBLIC_BATCH_AEVUM after deploy.</div>
          ) : (
            <>
              <label className="field">
                Recipients (CSV)
                <textarea
                  value={csv}
                  onChange={(e) => setCsv(e.target.value)}
                  rows={6}
                  style={{ fontFamily: "var(--font-mono)", fontSize: 13 }}
                />
                <span className="hint">{preview.length} recipients · address,amount per line</span>
              </label>
              <label className="field">
                Payment reference
                <input value={paymentRef} readOnly className="mono" />
              </label>
              {error && <div className="callout bad">{error}</div>}
              {note && <div className="callout">{note}</div>}
              <div className="row-actions">
                <button type="button" className="btn primary" disabled={isPending} onClick={() => void createRun()}>
                  {isPending ? "Working…" : "Create, fund & authorize run"}
                </button>
              </div>
              {lastRun != null && recipients.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <h3 style={{ fontSize: "1rem" }}>Claims for run #{lastRun.toString()}</h3>
                  <p className="hint" style={{ marginBottom: 10 }}>
                    Share the downloaded claim pack JSON. Each employee claims from their own wallet (also in Inbox).
                  </p>
                  <div className="list">
                    {(myClaimIndexes.length ? myClaimIndexes : recipients.map((_, i) => i)).map((i) => {
                      const r = recipients[i];
                      const isMine = Boolean(address && r.address.toLowerCase() === address.toLowerCase());
                      return (
                        <div key={`${r.address}-${i}`} className="list-item">
                          <div className="stack">
                            <strong className="mono">{r.address}</strong>
                            <span className="meta">{r.amount} tUSD8</span>
                          </div>
                          <button
                            type="button"
                            className="btn secondary"
                            disabled={isPending || !isMine}
                            onClick={() => void claimOne(i)}
                          >
                            {isMine ? "Claim to wallet" : "Switch wallet"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </NetworkGate>
        </div>
      </DashPanel>

      <DashPanel title="Your payroll runs">
        <NetworkGate>
          {!ids?.length ? (
            <div className="dash-empty">No payroll runs yet.</div>
          ) : (
            <div className="list">
              {[...ids].reverse().map((id) => (
                <RunRow key={id.toString()} id={id} />
              ))}
            </div>
          )}
        </NetworkGate>
      </DashPanel>
    </DashPage>
  );
}

function RunRow({ id }: { id: bigint }) {
  const { net } = useNetwork();
  const { writeContractAsync, isPending } = useWriteContract();
  const { data: run, refetch } = useReadContract({
    address: net.batch,
    abi: batchPayoutAbi,
    functionName: "runOf",
    args: [id],
  });
  if (!run) return null;
  const status = Number(run.status);

  async function close() {
    if (!net.batch) return;
    const hash = await writeContractAsync({
      address: net.batch,
      abi: batchPayoutAbi,
      functionName: "closeAndRefund",
      args: [id],
    });
    await waitForTransactionReceipt(wagmiConfig, { hash });
    await refetch();
  }

  return (
    <div className="list-item">
      <div className="stack">
        <strong>
          #{id.toString()} · {formatUnits(run.totalAmount, TUSD8_DECIMALS)} tUSD8
        </strong>
        <span className="meta">
          {run.recipientCount.toString()} recipients · claimed{" "}
          {formatUnits(run.claimedAmount, TUSD8_DECIMALS)} · {batchStatusLabel(status)}
        </span>
      </div>
      {(status === BatchRunStatus.Authorized || status === BatchRunStatus.Funded) && (
        <button type="button" className="btn secondary" disabled={isPending} onClick={() => void close()}>
          Close & refund
        </button>
      )}
    </div>
  );
}
