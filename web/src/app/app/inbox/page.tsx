"use client";

import {
  AgreementStatus,
  batchPayoutAbi,
  bizpayEscrowAbi,
  orgVaultAbi,
  tokenDistributorAbi,
  TUSD8_DECIMALS,
  TUSD8_ADDRESS,
} from "@aevum-kit/aevum";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  formatUnits,
  parseAbiItem,
  parseUnits,
  type Address,
  type Hex,
} from "viem";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";
import { DashHeader, DashPage, DashPanel } from "@/components/dash";
import { NetworkGate } from "@/components/NetworkGate";
import { merkleLeaf, payoutStatusLabel, statusLabel, statusTone } from "@/lib/bizpay";
import {
  allocationsForWallet,
  listClaimPacks,
  parseClaimPackFile,
  saveClaimPack,
  type ClaimPack,
} from "@/lib/claim-packs";
import { explain } from "@/lib/errors";
import { useNetwork } from "@/lib/network";
import { wagmiConfig } from "@/lib/wagmi";

const proposedEvent = parseAbiItem(
  "event PayoutProposed(uint256 indexed payoutId, address indexed org, address indexed payee, uint256 amount, bytes32 paymentRef, uint8 kind)",
);
const executedEvent = parseAbiItem(
  "event PayoutExecuted(uint256 indexed payoutId, address indexed payee, uint256 amount)",
);

type VaultPayeeRow = {
  payoutId: bigint;
  org: Address;
  amount: bigint;
  status: number;
};

export default function InboxPage() {
  const { address } = useAccount();
  const { net } = useNetwork();
  const publicClient = usePublicClient({ chainId: net.chain.id });
  const { writeContractAsync, isPending } = useWriteContract();

  const [packs, setPacks] = useState<ClaimPack[]>([]);
  const [vaultRows, setVaultRows] = useState<VaultPayeeRow[]>([]);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [importHint, setImportHint] = useState<string | null>(null);

  const refreshPacks = useCallback(() => {
    setPacks(listClaimPacks());
  }, []);

  useEffect(() => {
    refreshPacks();
  }, [refreshPacks]);

  const { data: agreementIds } = useReadContract({
    address: net.escrow,
    abi: bizpayEscrowAbi,
    functionName: "agreementsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.escrow && address) },
  });

  const myClaims = useMemo(() => {
    if (!address) return [];
    const rows: Array<{ pack: ClaimPack; amount: string; proof: Hex[] }> = [];
    for (const pack of packs) {
      if (pack.chainId && pack.chainId !== net.chain.id) continue;
      for (const alloc of allocationsForWallet(pack, address)) {
        rows.push({ pack, amount: alloc.amount, proof: alloc.proof });
      }
    }
    return rows;
  }, [packs, address, net.chain.id]);

  useEffect(() => {
    if (!address || !net.vault || !publicClient) {
      setVaultRows([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setVaultLoading(true);
      try {
        const fromBlock = net.deployBlock ?? 0n;
        const proposed = await publicClient.getLogs({
          address: net.vault,
          event: proposedEvent,
          args: { payee: address },
          fromBlock,
          toBlock: "latest",
        });
        const executed = await publicClient.getLogs({
          address: net.vault,
          event: executedEvent,
          args: { payee: address },
          fromBlock,
          toBlock: "latest",
        });
        const executedIds = new Set(
          executed.map((l) => (l.args.payoutId as bigint).toString()),
        );
        const byId = new Map<string, VaultPayeeRow>();
        for (const log of proposed) {
          const id = log.args.payoutId as bigint;
          byId.set(id.toString(), {
            payoutId: id,
            org: log.args.org as Address,
            amount: log.args.amount as bigint,
            status: executedIds.has(id.toString()) ? 3 : 1,
          });
        }
        for (const log of executed) {
          const id = log.args.payoutId as bigint;
          const key = id.toString();
          const existing = byId.get(key);
          if (existing) {
            existing.status = 3;
            existing.amount = (log.args.amount as bigint) ?? existing.amount;
          } else {
            byId.set(key, {
              payoutId: id,
              org: "0x0000000000000000000000000000000000000000",
              amount: log.args.amount as bigint,
              status: 3,
            });
          }
        }
        // Enrich status from chain when possible
        const enriched: VaultPayeeRow[] = [];
        for (const row of byId.values()) {
          try {
            const p = await publicClient.readContract({
              address: net.vault!,
              abi: orgVaultAbi,
              functionName: "payoutOf",
              args: [row.payoutId],
            });
            enriched.push({
              payoutId: row.payoutId,
              org: p.org,
              amount: p.amount,
              status: Number(p.status),
            });
          } catch {
            enriched.push(row);
          }
        }
        if (!cancelled) {
          setVaultRows(enriched.sort((a, b) => Number(b.payoutId - a.payoutId)));
        }
      } catch {
        if (!cancelled) setVaultRows([]);
      } finally {
        if (!cancelled) setVaultLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [address, net.vault, net.deployBlock, publicClient]);

  async function onImportPack(file: File | null) {
    if (!file) return;
    setImportHint(null);
    setError(null);
    try {
      const text = await file.text();
      const pack = parseClaimPackFile(text);
      saveClaimPack(pack);
      refreshPacks();
      setImportHint(`Imported ${pack.kind} claim pack #${pack.id}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not import claim pack");
    }
  }

  async function claimAllocation(pack: ClaimPack, amountStr: string, proof: Hex[]) {
    if (!address) return;
    setError(null);
    setNote(null);
    try {
      const amount = parseUnits(amountStr, TUSD8_DECIMALS);
      const id = BigInt(pack.id);
      if (pack.kind === "distribute") {
        if (!net.distributor) throw new Error("Distributor not configured");
        const hash = await writeContractAsync({
          address: net.distributor,
          abi: tokenDistributorAbi,
          functionName: "claim",
          args: [id, address, amount, proof],
        });
        setNote("Claiming distribution…");
        await waitForTransactionReceipt(wagmiConfig, { hash });
      } else {
        if (!net.batch) throw new Error("Batch payroll not configured");
        const hash = await writeContractAsync({
          address: net.batch,
          abi: batchPayoutAbi,
          functionName: "claim",
          args: [id, address, amount, proof],
        });
        setNote("Claiming payroll…");
        await waitForTransactionReceipt(wagmiConfig, { hash });
      }
      setNote("Claim confirmed — tUSD8 is in this wallet.");
    } catch (e) {
      setError(explain(e));
      setNote(null);
    }
  }

  return (
    <DashPage>
      <DashHeader
        eyebrow="Inbox"
        title="Recipient inbox"
        lead="Agreements, vault payouts, and claimable payroll or distribution allocations for this wallet."
      />

      {error ? <div className="callout bad">{error}</div> : null}
      {note ? <div className="callout">{note}</div> : null}
      {importHint ? <div className="callout">{importHint}</div> : null}

      <DashPanel title="Claimable allocations">
        <div className="dash-panel-body">
          <NetworkGate>
            <label className="field">
              Import claim pack (JSON)
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e) => void onImportPack(e.target.files?.[0] ?? null)}
              />
              <span className="hint">
                Creators download a pack after create. Import it here (or keep it on the same browser) to claim.
              </span>
            </label>
            {!address ? (
              <div className="dash-empty">Connect a wallet to see claims.</div>
            ) : !myClaims.length ? (
              <div className="dash-empty">
                No allocations for this wallet yet. Import a claim pack or create a campaign that includes you.
              </div>
            ) : (
              <div className="list">
                {myClaims.map(({ pack, amount, proof }) => (
                  <ClaimRow
                    key={`${pack.kind}-${pack.id}-${amount}`}
                    pack={pack}
                    amount={amount}
                    proof={proof}
                    wallet={address}
                    busy={isPending}
                    onClaim={() => void claimAllocation(pack, amount, proof)}
                  />
                ))}
              </div>
            )}
          </NetworkGate>
        </div>
      </DashPanel>

      <DashPanel title="Vault payouts to you">
        <div className="dash-panel-body">
          <NetworkGate>
            {!net.vault ? (
              <div className="dash-empty">Vault not configured.</div>
            ) : vaultLoading ? (
              <div className="dash-empty">Loading vault payouts…</div>
            ) : !vaultRows.length ? (
              <div className="dash-empty">No vault payouts for this wallet yet.</div>
            ) : (
              <div className="list">
                {vaultRows.map((row) => (
                  <div key={row.payoutId.toString()} className="list-item">
                    <div className="stack">
                      <strong>
                        Payout #{row.payoutId.toString()} · {formatUnits(row.amount, TUSD8_DECIMALS)}{" "}
                        tUSD8
                      </strong>
                      <span className="meta mono">
                        Org {row.org.slice(0, 10)}…
                        {row.status === 3 ? " · settled in your wallet" : ""}
                      </span>
                    </div>
                    <span className={`chip ${row.status === 3 ? "good" : "warn"}`}>
                      {payoutStatusLabel(row.status)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </NetworkGate>
        </div>
      </DashPanel>

      <DashPanel title="Your agreements">
        <NetworkGate>
          {!agreementIds?.length ? (
            <div className="dash-empty">No agreements for this wallet yet.</div>
          ) : (
            <div className="list">
              {agreementIds.map((id) => (
                <AgreementRow key={id.toString()} id={id} />
              ))}
            </div>
          )}
        </NetworkGate>
      </DashPanel>
    </DashPage>
  );
}

function ClaimRow({
  pack,
  amount,
  proof,
  wallet,
  busy,
  onClaim,
}: {
  pack: ClaimPack;
  amount: string;
  proof: Hex[];
  wallet: Address;
  busy: boolean;
  onClaim: () => void;
}) {
  const { net } = useNetwork();
  const amountWei = useMemo(() => {
    try {
      return parseUnits(amount, TUSD8_DECIMALS);
    } catch {
      return 0n;
    }
  }, [amount]);
  const leaf = useMemo(() => merkleLeaf(wallet, amountWei), [wallet, amountWei]);

  const contract =
    pack.kind === "distribute"
      ? { address: net.distributor, abi: tokenDistributorAbi }
      : { address: net.batch, abi: batchPayoutAbi };

  const { data: alreadyClaimed, refetch } = useReadContract({
    address: contract.address,
    abi: contract.abi,
    functionName: "claimed",
    args: [BigInt(pack.id), leaf],
    query: { enabled: Boolean(contract.address && amountWei > 0n) },
  });

  return (
    <div className="list-item">
      <div className="stack">
        <strong>
          {pack.kind === "distribute" ? "Campaign" : "Payroll"} #{pack.id} · {amount} tUSD8
        </strong>
        <span className="meta">
          {alreadyClaimed ? "Already claimed" : "Ready to claim to this wallet"}
          {pack.token.toLowerCase() !== TUSD8_ADDRESS.toLowerCase()
            ? ` · token ${pack.token.slice(0, 10)}…`
            : ""}
        </span>
      </div>
      <button
        type="button"
        className="btn primary"
        disabled={busy || Boolean(alreadyClaimed)}
        onClick={() => {
          onClaim();
          void refetch();
        }}
      >
        {alreadyClaimed ? "Claimed" : "Claim to wallet"}
      </button>
    </div>
  );
}

function AgreementRow({ id }: { id: bigint }) {
  const { address } = useAccount();
  const { net } = useNetwork();
  const { data: a } = useReadContract({
    address: net.escrow,
    abi: bizpayEscrowAbi,
    functionName: "agreementOf",
    args: [id],
  });
  if (!a) return null;
  const mine =
    address &&
    (a.supplier.toLowerCase() === address.toLowerCase() ||
      a.buyer.toLowerCase() === address.toLowerCase() ||
      a.approver.toLowerCase() === address.toLowerCase());
  if (!mine) return null;
  const role =
    address?.toLowerCase() === a.supplier.toLowerCase()
      ? "Supplier"
      : address?.toLowerCase() === a.buyer.toLowerCase()
        ? "Buyer"
        : "Approver";
  const waiting = Number(a.status) === AgreementStatus.AwaitingSupplier && role === "Supplier";

  return (
    <Link className="list-item" href={`/app/payments/${id.toString()}`}>
      <div className="stack">
        <strong>
          #{id.toString()} · {formatUnits(a.amount, TUSD8_DECIMALS)} tUSD8
        </strong>
        <span className="meta">
          {role}
          {waiting ? " · action needed" : ""}
        </span>
      </div>
      <span className={`chip ${statusTone(a.status)}`}>{statusLabel(a.status)}</span>
    </Link>
  );
}
