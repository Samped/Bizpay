"use client";

import { bizpayEscrowAbi, erc20Abi, TUSD8_DECIMALS } from "@aevum-kit/aevum";
import Link from "next/link";
import { useState } from "react";
import {
  formatUnits,
  isAddress,
  parseUnits,
  type Address,
  type Hex,
} from "viem";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";
import { DashHeader, DashPage, DashPanel } from "@/components/dash";
import { NetworkGate } from "@/components/NetworkGate";
import { generatePaymentRef, hashText, paymentRefBytes, statusLabel, statusTone } from "@/lib/bizpay";
import { explain } from "@/lib/errors";
import { useNetwork } from "@/lib/network";
import { wagmiConfig } from "@/lib/wagmi";

export default function AgreementsPage() {
  const { address } = useAccount();
  const { net } = useNetwork();
  const { writeContractAsync, isPending } = useWriteContract();

  const [counterparty, setCounterparty] = useState("");
  const [paymentRef, setPaymentRef] = useState(() => generatePaymentRef("AGR"));
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [description, setDescription] = useState("");
  const [approver, setApprover] = useState("");
  const [requirePayee, setRequirePayee] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const { data: ids, refetch } = useReadContract({
    address: net.escrow,
    abi: bizpayEscrowAbi,
    functionName: "agreementsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.escrow && address) },
  });

  async function createAgreement() {
    setError(null);
    setStatus(null);
    if (!net.escrow || !address) return;
    if (!isAddress(counterparty)) {
      setError("Enter a valid counterparty wallet (0x…).");
      return;
    }
    const approverAddr = (approver || address) as Address;
    if (!isAddress(approverAddr)) {
      setError("Enter a valid approver address.");
      return;
    }
    const resolvedRef = paymentRef.trim() || generatePaymentRef("AGR");
    if (resolvedRef !== paymentRef) setPaymentRef(resolvedRef);

    let value: bigint;
    try {
      value = parseUnits(amount || "0", TUSD8_DECIMALS);
    } catch {
      setError("Invalid amount.");
      return;
    }
    if (value <= 0n) {
      setError("Amount must be greater than zero.");
      return;
    }

    const expiresAt = dueDate
      ? BigInt(Math.floor(new Date(`${dueDate}T23:59:59Z`).getTime() / 1000))
      : BigInt(Math.floor(Date.now() / 1000) + 14 * 86400);

    try {
      setStatus("Confirm create agreement in your wallet…");
      const createHash = await writeContractAsync({
        address: net.escrow,
        abi: bizpayEscrowAbi,
        functionName: "createAgreement",
        args: [
          counterparty as Address,
          value,
          paymentRefBytes(resolvedRef),
          hashText(resolvedRef) as Hex,
          hashText(description || resolvedRef),
          expiresAt,
          approverAddr,
          requirePayee,
        ],
      });
      setStatus("Waiting for create confirmation…");
      await waitForTransactionReceipt(wagmiConfig, { hash: createHash });

      const { readContract } = await import("wagmi/actions");
      const nextIds = (await readContract(wagmiConfig, {
        address: net.escrow,
        abi: bizpayEscrowAbi,
        functionName: "agreementsOf",
        args: [address],
      })) as readonly bigint[];
      const latest = nextIds.length ? nextIds[nextIds.length - 1] : 0n;

      setStatus("Approve tUSD8 for escrow…");
      const tokenAddr = (await readContract(wagmiConfig, {
        address: net.escrow,
        abi: bizpayEscrowAbi,
        functionName: "token",
      })) as Address;
      const approveHash = await writeContractAsync({
        address: tokenAddr,
        abi: erc20Abi,
        functionName: "approve",
        args: [net.escrow, value],
      });
      await waitForTransactionReceipt(wagmiConfig, { hash: approveHash });

      setStatus("Fund escrow…");
      const fundHash = await writeContractAsync({
        address: net.escrow,
        abi: bizpayEscrowAbi,
        functionName: "fund",
        args: [latest],
      });
      await waitForTransactionReceipt(wagmiConfig, { hash: fundHash });

      setStatus("Agreement created and funded.");
      setPaymentRef(generatePaymentRef("AGR"));
      setAmount("");
      await refetch();
      window.location.href = `/app/payments/${latest.toString()}`;
    } catch (e) {
      setError(explain(e));
      setStatus(null);
    }
  }

  return (
    <DashPage>
      <DashHeader
        eyebrow="Agreements"
        title="Escrow agreements"
        lead="Create and fund in one flow. Approver authorizes release when ready — counterparty accept is optional."
      />
      <DashPanel title="New agreement">
        <div className="dash-panel-body">
        <NetworkGate>
          <div className="form-grid two">
            <label className="field">
              Counterparty wallet
              <input
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                placeholder="0x…"
              />
            </label>
            <label className="field">
              Payment reference
              <input value={paymentRef} readOnly className="mono" aria-readonly="true" />
              <span className="hint">Auto-generated</span>
            </label>
            <label className="field">
              Amount (tUSD8)
              <input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="50.00" />
            </label>
            <label className="field">
              Expiry date
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </label>
            <label className="field">
              Approver wallet
              <input
                value={approver}
                onChange={(e) => setApprover(e.target.value)}
                placeholder="defaults to you"
              />
              <span className="hint">Must match the wallet that will authorize release</span>
            </label>
            <label className="field">
              Description
              <input value={description} onChange={(e) => setDescription(e.target.value)} />
            </label>
          </div>
          <label className="field" style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
            <input
              type="checkbox"
              checked={requirePayee}
              onChange={(e) => setRequirePayee(e.target.checked)}
            />
            Require payee registration before release
          </label>
          {error && <div className="callout bad">{error}</div>}
          {status && <div className="callout">{status}</div>}
          <div className="row-actions">
            <button
              type="button"
              className="btn primary"
              disabled={isPending}
              onClick={() => void createAgreement()}
            >
              {isPending ? "Working…" : "Create & fund"}
            </button>
          </div>
        </NetworkGate>
        </div>
      </DashPanel>

      <DashPanel title="Your agreements">
        <NetworkGate>
          {!ids?.length ? (
            <div className="dash-empty">No agreements yet.</div>
          ) : (
            <div className="list">
              {ids.map((id) => (
                <AgreementRow key={id.toString()} id={id} />
              ))}
            </div>
          )}
        </NetworkGate>
      </DashPanel>
    </DashPage>
  );
}

function AgreementRow({ id }: { id: bigint }) {
  const { net } = useNetwork();
  const { data: a } = useReadContract({
    address: net.escrow,
    abi: bizpayEscrowAbi,
    functionName: "agreementOf",
    args: [id],
  });
  if (!a) return null;
  return (
    <Link className="list-item" href={`/app/payments/${id.toString()}`}>
      <div className="stack">
        <strong>
          #{id.toString()} · {formatUnits(a.amount, TUSD8_DECIMALS)} tUSD8
        </strong>
        <span className="meta">
          Payee {a.supplier.slice(0, 8)}… · ref {a.paymentRef.slice(0, 10)}…
        </span>
      </div>
      <span className={`chip ${statusTone(a.status)}`}>{statusLabel(a.status)}</span>
    </Link>
  );
}
