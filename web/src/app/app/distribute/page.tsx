"use client";

import { erc20Abi, tokenDistributorAbi, TUSD8_ADDRESS, TUSD8_DECIMALS } from "@aevum-kit/aevum";
import { useMemo, useState } from "react";
import { formatUnits, isAddress, parseUnits, type Address, type Hex } from "viem";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";
import { DashHeader, DashPage, DashPanel } from "@/components/dash";
import { NetworkGate } from "@/components/NetworkGate";
import {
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

export default function DistributePage() {
  const { address } = useAccount();
  const { net } = useNetwork();
  const { writeContractAsync, isPending } = useWriteContract();
  const [csv, setCsv] = useState("0x70997970C51812dc3A010C7d01b50e0d17dc79C8,10.00\n");
  const [days, setDays] = useState("7");
  const [campaignRef, setCampaignRef] = useState(() => generatePaymentRef("DST"));
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [lastId, setLastId] = useState<bigint | null>(null);
  const [proofs, setProofs] = useState<Hex[][]>([]);
  const [recipients, setRecipients] = useState<RecipientRow[]>([]);

  const preview = useMemo(() => parseCsv(csv), [csv]);

  const { data: ids, refetch } = useReadContract({
    address: net.distributor,
    abi: tokenDistributorAbi,
    functionName: "campaignsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.distributor && address) },
  });

  async function createCampaign() {
    if (!net.distributor || !address) return;
    setError(null);
    const rows = parseCsv(csv);
    if (!rows.length) {
      setError("Add at least one allocation row.");
      return;
    }
    try {
      const amounts = rows.map((r) => parseUnits(r.amount, TUSD8_DECIMALS));
      const leaves = rows.map((r, i) => merkleLeaf(r.address, amounts[i]));
      const { root, proofs: p } = buildMerkleTree(leaves);
      const total = amounts.reduce((a, b) => a + b, 0n);
      const start = BigInt(Math.floor(Date.now() / 1000));
      const end = start + BigInt(Math.max(1, Number(days) || 7) * 86400);
      const ref = campaignRef.trim() || generatePaymentRef("DST");

      setNote("Creating campaign…");
      const hash = await writeContractAsync({
        address: net.distributor,
        abi: tokenDistributorAbi,
        functionName: "createCampaign",
        args: [TUSD8_ADDRESS, root, total, start, end, paymentRefBytes(ref)],
      });
      await waitForTransactionReceipt(wagmiConfig, { hash });

      const { readContract } = await import("wagmi/actions");
      const list = (await readContract(wagmiConfig, {
        address: net.distributor,
        abi: tokenDistributorAbi,
        functionName: "campaignsOf",
        args: [address],
      })) as readonly bigint[];
      const id = list[list.length - 1];

      setNote("Approving + funding campaign…");
      const approveHash = await writeContractAsync({
        address: TUSD8_ADDRESS,
        abi: erc20Abi,
        functionName: "approve",
        args: [net.distributor, total],
      });
      await waitForTransactionReceipt(wagmiConfig, { hash: approveHash });
      const fundHash = await writeContractAsync({
        address: net.distributor,
        abi: tokenDistributorAbi,
        functionName: "fundCampaign",
        args: [id],
      });
      await waitForTransactionReceipt(wagmiConfig, { hash: fundHash });

      setLastId(id);
      setProofs(p);
      setRecipients(rows);
      const pack = buildClaimPack({
        kind: "distribute",
        id,
        chainId: net.chain.id,
        token: TUSD8_ADDRESS,
        recipients: rows,
        proofs: p,
      });
      persistAndDownloadClaimPack(pack);
      setCampaignRef(generatePaymentRef("DST"));
      setNote(
        `Campaign #${id.toString()} live — claim pack downloaded. Recipients claim from Inbox or below.`,
      );
      await refetch();
    } catch (e) {
      setError(explain(e));
      setNote(null);
    }
  }

  async function claimOne(index: number) {
    if (!net.distributor || lastId == null || !recipients[index] || !address) return;
    try {
      const row = recipients[index];
      if (row.address.toLowerCase() !== address.toLowerCase()) {
        setError("Connect the recipient wallet to claim this allocation.");
        return;
      }
      const amount = parseUnits(row.amount, TUSD8_DECIMALS);
      const hash = await writeContractAsync({
        address: net.distributor,
        abi: tokenDistributorAbi,
        functionName: "claim",
        args: [lastId, row.address, amount, proofs[index] || []],
      });
      setNote("Claiming…");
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
        eyebrow="Distribute"
        title="Token distribution"
        lead="Create a merkle campaign, fund it with tUSD8, open claims, then clawback leftovers after the campaign ends."
      />
      <DashPanel title="Create campaign">
        <div className="dash-panel-body">
        <NetworkGate>
          {!net.distributor ? (
            <div className="callout warn">
              Distributor not configured. Set NEXT_PUBLIC_DISTRIBUTOR_AEVUM after deploy.
            </div>
          ) : (
            <>
              <label className="field">
                Allocations (CSV)
                <textarea
                  value={csv}
                  onChange={(e) => setCsv(e.target.value)}
                  rows={6}
                  style={{ fontFamily: "var(--font-mono)", fontSize: 13 }}
                />
                <span className="hint">{preview.length} recipients</span>
              </label>
              <div className="form-grid two">
                <label className="field">
                  Campaign length (days)
                  <input value={days} onChange={(e) => setDays(e.target.value)} />
                </label>
                <label className="field">
                  Campaign reference
                  <input value={campaignRef} readOnly className="mono" />
                </label>
              </div>
              {error && <div className="callout bad">{error}</div>}
              {note && <div className="callout">{note}</div>}
              <div className="row-actions">
                <button type="button" className="btn primary" disabled={isPending} onClick={() => void createCampaign()}>
                  {isPending ? "Working…" : "Create & fund campaign"}
                </button>
              </div>
              {lastId != null && recipients.length > 0 && (
                <div style={{ marginTop: 16 }}>
                  <h3 style={{ fontSize: "1rem" }}>Claims for campaign #{lastId.toString()}</h3>
                  <p className="hint" style={{ marginBottom: 10 }}>
                    Share the downloaded claim pack JSON. Each wallet claims its own row (also in Inbox).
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

      <DashPanel title="Your campaigns">
        <NetworkGate>
          {!ids?.length ? (
            <div className="dash-empty">No campaigns yet.</div>
          ) : (
            <div className="list">
              {[...ids].reverse().map((id) => (
                <CampaignRow key={id.toString()} id={id} />
              ))}
            </div>
          )}
        </NetworkGate>
      </DashPanel>
    </DashPage>
  );
}

function CampaignRow({ id }: { id: bigint }) {
  const { net } = useNetwork();
  const { writeContractAsync, isPending } = useWriteContract();
  const { data: c, refetch } = useReadContract({
    address: net.distributor,
    abi: tokenDistributorAbi,
    functionName: "campaignOf",
    args: [id],
  });
  if (!c) return null;

  async function clawback() {
    if (!net.distributor) return;
    const hash = await writeContractAsync({
      address: net.distributor,
      abi: tokenDistributorAbi,
      functionName: "clawback",
      args: [id],
    });
    await waitForTransactionReceipt(wagmiConfig, { hash });
    await refetch();
  }

  const ended = Number(c.endTime) * 1000 < Date.now();

  return (
    <div className="list-item">
      <div className="stack">
        <strong>
          #{id.toString()} · {formatUnits(c.totalAmount, TUSD8_DECIMALS)} tUSD8
        </strong>
        <span className="meta">
          Claimed {formatUnits(c.claimedAmount, TUSD8_DECIMALS)} ·{" "}
          {c.closed ? "closed" : c.funded ? (ended ? "ended" : "live") : "unfunded"}
        </span>
      </div>
      {c.funded && !c.closed && ended && (
        <button type="button" className="btn secondary" disabled={isPending} onClick={() => void clawback()}>
          Clawback
        </button>
      )}
    </div>
  );
}
