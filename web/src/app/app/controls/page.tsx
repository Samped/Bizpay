"use client";

import { bizpayEscrowAbi, controlsRegistryAbi, TUSD8_DECIMALS } from "@aevum-kit/aevum";
import { useState } from "react";
import { formatUnits, parseUnits } from "viem";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";
import { DashHeader, DashPage, DashPanel } from "@/components/dash";
import { NetworkGate } from "@/components/NetworkGate";
import { explain } from "@/lib/errors";
import { useNetwork } from "@/lib/network";
import { wagmiConfig } from "@/lib/wagmi";

export default function ControlsPage() {
  const { address } = useAccount();
  const { net } = useNetwork();
  const { writeContractAsync, isPending } = useWriteContract();
  const [paymentCap, setPaymentCap] = useState("1000");
  const [spendCap, setSpendCap] = useState("5000");
  const [periodDays, setPeriodDays] = useState("30");
  const [dualThreshold, setDualThreshold] = useState("0");
  const [maxBatch, setMaxBatch] = useState("500");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const { data: escrowControls, refetch: refetchEscrow } = useReadContract({
    address: net.escrow,
    abi: bizpayEscrowAbi,
    functionName: "controlsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.escrow && address) },
  });

  const { data: orgControls, refetch: refetchOrg } = useReadContract({
    address: net.controls,
    abi: controlsRegistryAbi,
    functionName: "controlsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.controls && address) },
  });

  async function saveEscrow() {
    if (!net.escrow) return;
    setError(null);
    try {
      const hash = await writeContractAsync({
        address: net.escrow,
        abi: bizpayEscrowAbi,
        functionName: "setBuyerControls",
        args: [
          parseUnits(paymentCap || "0", TUSD8_DECIMALS),
          parseUnits(spendCap || "0", TUSD8_DECIMALS),
          BigInt(Math.max(0, Number(periodDays) || 0) * 86400),
        ],
      });
      setNote("Saving agreement controls…");
      await waitForTransactionReceipt(wagmiConfig, { hash });
      setNote("Agreement controls updated.");
      await refetchEscrow();
    } catch (e) {
      setError(explain(e));
      setNote(null);
    }
  }

  async function saveOrg() {
    if (!net.controls) return;
    setError(null);
    try {
      const hash = await writeContractAsync({
        address: net.controls,
        abi: controlsRegistryAbi,
        functionName: "setControls",
        args: [
          parseUnits(paymentCap || "0", TUSD8_DECIMALS),
          parseUnits(spendCap || "0", TUSD8_DECIMALS),
          BigInt(Math.max(0, Number(periodDays) || 0) * 86400),
          parseUnits(dualThreshold || "0", TUSD8_DECIMALS),
          Number(maxBatch) || 0,
        ],
      });
      setNote("Saving org policy…");
      await waitForTransactionReceipt(wagmiConfig, { hash });
      setNote("Org controls updated (vault / payroll).");
      await refetchOrg();
    } catch (e) {
      setError(explain(e));
      setNote(null);
    }
  }

  return (
    <DashPage>
      <DashHeader
        eyebrow="Controls"
        title="Spend controls"
        lead="Per-payment caps, rolling spend, dual-approver threshold, and max batch size. Zero means unlimited. Enforced on-chain."
      />
      <DashPanel title="Policy">
        <div className="dash-panel-body">
          <NetworkGate>
            {escrowControls && (
              <div className="callout" style={{ marginBottom: 12 }}>
                Agreements: payment cap {formatUnits(escrowControls[0], TUSD8_DECIMALS)} · spend{" "}
                {formatUnits(escrowControls[1], TUSD8_DECIMALS)} · spent{" "}
                {formatUnits(escrowControls[3], TUSD8_DECIMALS)}
              </div>
            )}
            {orgControls && (
              <div className="callout" style={{ marginBottom: 16 }}>
                Org policy: dual ≥ {formatUnits(orgControls[5], TUSD8_DECIMALS)} · max batch{" "}
                {orgControls[6].toString()} · spent {formatUnits(orgControls[3], TUSD8_DECIMALS)}
              </div>
            )}
            <div className="form-grid two">
              <label className="field">
                Max per payment (tUSD8)
                <input value={paymentCap} onChange={(e) => setPaymentCap(e.target.value)} />
              </label>
              <label className="field">
                Rolling spend cap (tUSD8)
                <input value={spendCap} onChange={(e) => setSpendCap(e.target.value)} />
              </label>
              <label className="field">
                Spend period (days)
                <input value={periodDays} onChange={(e) => setPeriodDays(e.target.value)} />
              </label>
              <label className="field">
                Dual-approver threshold (tUSD8)
                <input value={dualThreshold} onChange={(e) => setDualThreshold(e.target.value)} />
                <span className="hint">Org vault only — 0 disables</span>
              </label>
              <label className="field">
                Max batch size
                <input value={maxBatch} onChange={(e) => setMaxBatch(e.target.value)} />
              </label>
            </div>
            {error && <div className="callout bad">{error}</div>}
            {note && <div className="callout">{note}</div>}
            <div className="row-actions">
              <button type="button" className="btn primary" disabled={isPending} onClick={() => void saveEscrow()}>
                Save agreement controls
              </button>
              <button
                type="button"
                className="btn secondary"
                disabled={isPending || !net.controls}
                onClick={() => void saveOrg()}
              >
                Save org policy
              </button>
            </div>
          </NetworkGate>
        </div>
      </DashPanel>
    </DashPage>
  );
}
