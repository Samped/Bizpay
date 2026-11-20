"use client";

import { erc20Abi, orgVaultAbi, PayoutKind, PayoutStatus, TUSD8_ADDRESS, TUSD8_DECIMALS } from "@aevum-kit/aevum";
import Link from "next/link";
import { useState } from "react";
import { formatUnits, isAddress, parseUnits, type Address } from "viem";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";
import { DashHeader, DashPage, DashPanel } from "@/components/dash";
import { NetworkGate } from "@/components/NetworkGate";
import { generatePaymentRef, paymentRefBytes, payoutStatusLabel } from "@/lib/bizpay";
import { explain } from "@/lib/errors";
import { useNetwork } from "@/lib/network";
import { wagmiConfig } from "@/lib/wagmi";

export default function PayoutsPage() {
  const { address } = useAccount();
  const { net } = useNetwork();
  const { writeContractAsync, isPending } = useWriteContract();

  const [payee, setPayee] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentRef, setPaymentRef] = useState(() => generatePaymentRef("PAY"));
  const [depositAmt, setDepositAmt] = useState("100");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const { data: vaultBal, refetch: refetchBal } = useReadContract({
    address: net.vault,
    abi: orgVaultAbi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.vault && address) },
  });

  const { data: ids, refetch: refetchIds } = useReadContract({
    address: net.vault,
    abi: orgVaultAbi,
    functionName: "payoutsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.vault && address) },
  });

  async function bootstrap() {
    if (!net.vault || !address) return;
    setError(null);
    try {
      const hash = await writeContractAsync({
        address: net.vault,
        abi: orgVaultAbi,
        functionName: "bootstrapOrg",
        args: [address],
      });
      setNote("Bootstrapping org roles…");
      await waitForTransactionReceipt(wagmiConfig, { hash });
      setNote("Org vault roles ready.");
    } catch (e) {
      setError(explain(e));
      setNote(null);
    }
  }

  async function deposit() {
    if (!net.vault || !address) return;
    setError(null);
    try {
      const value = parseUnits(depositAmt || "0", TUSD8_DECIMALS);
      const approveHash = await writeContractAsync({
        address: TUSD8_ADDRESS,
        abi: erc20Abi,
        functionName: "approve",
        args: [net.vault, value],
      });
      setNote("Approving tUSD8…");
      await waitForTransactionReceipt(wagmiConfig, { hash: approveHash });
      const hash = await writeContractAsync({
        address: net.vault,
        abi: orgVaultAbi,
        functionName: "deposit",
        args: [address, value],
      });
      setNote("Depositing…");
      await waitForTransactionReceipt(wagmiConfig, { hash });
      setNote("Vault funded.");
      await refetchBal();
    } catch (e) {
      setError(explain(e));
      setNote(null);
    }
  }

  async function propose() {
    if (!net.vault || !address) return;
    if (!isAddress(payee)) {
      setError("Enter a valid payee wallet.");
      return;
    }
    setError(null);
    try {
      const value = parseUnits(amount || "0", TUSD8_DECIMALS);
      if (value <= 0n) {
        setError("Amount must be greater than zero.");
        return;
      }
      const ref = paymentRef.trim() || generatePaymentRef("PAY");
      const hash = await writeContractAsync({
        address: net.vault,
        abi: orgVaultAbi,
        functionName: "proposePayout",
        args: [address, payee as Address, value, paymentRefBytes(ref), PayoutKind.Business],
      });
      setNote("Proposing payout…");
      await waitForTransactionReceipt(wagmiConfig, { hash });
      setNote("Payout proposed — authorize next.");
      setPaymentRef(generatePaymentRef("PAY"));
      setAmount("");
      await refetchIds();
    } catch (e) {
      setError(explain(e));
      setNote(null);
    }
  }

  return (
    <DashPage>
      <DashHeader
        eyebrow="Payouts"
        title="Business payouts"
        lead="Fund your org vault, propose a vendor payout, authorize, then execute — all on-chain."
      />
      <DashPanel title="Vault & propose">
        <div className="dash-panel-body">
        <NetworkGate>
          {!net.vault ? (
            <div className="callout warn">Vault contract not configured. Redeploy and set NEXT_PUBLIC_VAULT_AEVUM.</div>
          ) : (
            <>
              <div className="callout" style={{ marginBottom: 16 }}>
                Vault balance:{" "}
                <strong>
                  {vaultBal != null ? formatUnits(vaultBal, TUSD8_DECIMALS) : "—"} tUSD8
                </strong>
              </div>
              <div className="row-actions" style={{ marginBottom: 16 }}>
                <button type="button" className="btn secondary" disabled={isPending} onClick={() => void bootstrap()}>
                  Bootstrap org roles
                </button>
              </div>
              <div className="form-grid two">
                <label className="field">
                  Deposit amount
                  <input value={depositAmt} onChange={(e) => setDepositAmt(e.target.value)} />
                </label>
              </div>
              <div className="row-actions">
                <button type="button" className="btn secondary" disabled={isPending} onClick={() => void deposit()}>
                  Deposit to vault
                </button>
              </div>

              <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "20px 0" }} />

              <div className="form-grid two">
                <label className="field">
                  Payee wallet
                  <input value={payee} onChange={(e) => setPayee(e.target.value)} placeholder="0x…" />
                </label>
                <label className="field">
                  Amount (tUSD8)
                  <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="25.00" />
                </label>
                <label className="field">
                  Payment reference
                  <input value={paymentRef} readOnly className="mono" />
                </label>
              </div>
              {error && <div className="callout bad">{error}</div>}
              {note && <div className="callout">{note}</div>}
              <div className="row-actions">
                <button type="button" className="btn primary" disabled={isPending} onClick={() => void propose()}>
                  {isPending ? "Working…" : "Propose payout"}
                </button>
              </div>
            </>
          )}
        </NetworkGate>
        </div>
      </DashPanel>

      <DashPanel title="Payout queue">
        <NetworkGate>
          {!ids?.length ? (
            <div className="dash-empty">No payouts yet.</div>
          ) : (
            <div className="list">
              {[...ids].reverse().map((id) => (
                <PayoutRow key={id.toString()} id={id} />
              ))}
            </div>
          )}
        </NetworkGate>
      </DashPanel>
    </DashPage>
  );
}

function PayoutRow({ id }: { id: bigint }) {
  const { address } = useAccount();
  const { net } = useNetwork();
  const { writeContractAsync, isPending } = useWriteContract();
  const [err, setErr] = useState<string | null>(null);

  const { data: p, refetch } = useReadContract({
    address: net.vault,
    abi: orgVaultAbi,
    functionName: "payoutOf",
    args: [id],
  });

  if (!p || !address) return null;
  if (p.org.toLowerCase() !== address.toLowerCase()) return null;

  const status = Number(p.status);

  async function act(fn: "authorizePayout" | "secondAuthorizePayout" | "executePayout" | "cancelPayout") {
    if (!net.vault) return;
    setErr(null);
    try {
      const hash = await writeContractAsync({
        address: net.vault,
        abi: orgVaultAbi,
        functionName: fn,
        args: [id],
      });
      await waitForTransactionReceipt(wagmiConfig, { hash });
      await refetch();
    } catch (e) {
      setErr(explain(e));
    }
  }

  return (
    <div className="list-item" style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div className="stack">
          <strong>
            #{id.toString()} · {formatUnits(p.amount, TUSD8_DECIMALS)} tUSD8
          </strong>
          <span className="meta">
            To {p.payee.slice(0, 8)}… · {payoutStatusLabel(status)}
            {p.requireDual ? " · dual approver" : ""}
          </span>
        </div>
        <span className={`chip ${status === PayoutStatus.Executed ? "good" : status === PayoutStatus.Cancelled ? "bad" : "warn"}`}>
          {payoutStatusLabel(status)}
        </span>
      </div>
      <div className="row-actions">
        {status === PayoutStatus.Proposed && (
          <button type="button" className="btn primary" disabled={isPending} onClick={() => void act("authorizePayout")}>
            Authorize
          </button>
        )}
        {status === PayoutStatus.Authorized && p.requireDual && !p.secondApproved && (
          <button type="button" className="btn secondary" disabled={isPending} onClick={() => void act("secondAuthorizePayout")}>
            Second authorize
          </button>
        )}
        {status === PayoutStatus.Authorized && (!p.requireDual || p.secondApproved) && (
          <button type="button" className="btn primary" disabled={isPending} onClick={() => void act("executePayout")}>
            Execute
          </button>
        )}
        {(status === PayoutStatus.Proposed || status === PayoutStatus.Authorized) && (
          <button type="button" className="btn secondary" disabled={isPending} onClick={() => void act("cancelPayout")}>
            Cancel
          </button>
        )}
        <Link className="quiet" href={`/app/payments/vault-${id.toString()}`} style={{ display: "none" }} />
      </div>
      {err && <div className="callout bad">{err}</div>}
    </div>
  );
}
