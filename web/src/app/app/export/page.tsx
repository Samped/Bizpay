"use client";

import { batchPayoutAbi, bizpayEscrowAbi, orgVaultAbi, tokenDistributorAbi, TUSD8_DECIMALS } from "@aevum-kit/aevum";
import { useState } from "react";
import { formatUnits } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { DashHeader, DashPage, DashPanel } from "@/components/dash";
import { NetworkGate } from "@/components/NetworkGate";
import { batchStatusLabel, payoutStatusLabel, statusLabel } from "@/lib/bizpay";
import { useNetwork } from "@/lib/network";

function downloadCsv(filename: string, rows: string[][]) {
  const body = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([body], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ExportPage() {
  const { address } = useAccount();
  const { net } = useNetwork();
  const [note, setNote] = useState<string | null>(null);

  const { data: agreementIds } = useReadContract({
    address: net.escrow,
    abi: bizpayEscrowAbi,
    functionName: "agreementsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.escrow && address) },
  });
  const { data: payoutIds } = useReadContract({
    address: net.vault,
    abi: orgVaultAbi,
    functionName: "payoutsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.vault && address) },
  });
  const { data: runIds } = useReadContract({
    address: net.batch,
    abi: batchPayoutAbi,
    functionName: "runsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.batch && address) },
  });
  const { data: campaignIds } = useReadContract({
    address: net.distributor,
    abi: tokenDistributorAbi,
    functionName: "campaignsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.distributor && address) },
  });

  async function exportAgreements() {
    if (!net.escrow || !agreementIds?.length) {
      setNote("No agreements to export.");
      return;
    }
    const { readContract } = await import("wagmi/actions");
    const { wagmiConfig } = await import("@/lib/wagmi");
    const rows: string[][] = [["id", "amount", "status", "buyer", "supplier", "approver", "paymentRef", "expiresAt"]];
    for (const id of agreementIds) {
      const a = await readContract(wagmiConfig, {
        address: net.escrow,
        abi: bizpayEscrowAbi,
        functionName: "agreementOf",
        args: [id],
      });
      rows.push([
        id.toString(),
        formatUnits(a.amount, TUSD8_DECIMALS),
        statusLabel(a.status),
        a.buyer,
        a.supplier,
        a.approver,
        a.paymentRef,
        new Date(Number(a.expiresAt) * 1000).toISOString(),
      ]);
    }
    downloadCsv(`bizpay-agreements-${Date.now()}.csv`, rows);
    setNote(`Exported ${agreementIds.length} agreements.`);
  }

  async function exportPayouts() {
    if (!net.vault || !payoutIds?.length) {
      setNote("No vault payouts to export.");
      return;
    }
    const { readContract } = await import("wagmi/actions");
    const { wagmiConfig } = await import("@/lib/wagmi");
    const rows: string[][] = [["id", "amount", "status", "payee", "paymentRef", "requireDual"]];
    for (const id of payoutIds) {
      const p = await readContract(wagmiConfig, {
        address: net.vault,
        abi: orgVaultAbi,
        functionName: "payoutOf",
        args: [id],
      });
      rows.push([
        id.toString(),
        formatUnits(p.amount, TUSD8_DECIMALS),
        payoutStatusLabel(Number(p.status)),
        p.payee,
        p.paymentRef,
        String(p.requireDual),
      ]);
    }
    downloadCsv(`bizpay-payouts-${Date.now()}.csv`, rows);
    setNote(`Exported ${payoutIds.length} payouts.`);
  }

  async function exportRuns() {
    if (!net.batch || !runIds?.length) {
      setNote("No payroll runs to export.");
      return;
    }
    const { readContract } = await import("wagmi/actions");
    const { wagmiConfig } = await import("@/lib/wagmi");
    const rows: string[][] = [["id", "total", "claimed", "recipients", "status", "paymentRef"]];
    for (const id of runIds) {
      const r = await readContract(wagmiConfig, {
        address: net.batch,
        abi: batchPayoutAbi,
        functionName: "runOf",
        args: [id],
      });
      rows.push([
        id.toString(),
        formatUnits(r.totalAmount, TUSD8_DECIMALS),
        formatUnits(r.claimedAmount, TUSD8_DECIMALS),
        r.recipientCount.toString(),
        batchStatusLabel(Number(r.status)),
        r.paymentRef,
      ]);
    }
    downloadCsv(`bizpay-payroll-${Date.now()}.csv`, rows);
    setNote(`Exported ${runIds.length} payroll runs.`);
  }

  async function exportCampaigns() {
    if (!net.distributor || !campaignIds?.length) {
      setNote("No campaigns to export.");
      return;
    }
    const { readContract } = await import("wagmi/actions");
    const { wagmiConfig } = await import("@/lib/wagmi");
    const rows: string[][] = [["id", "token", "total", "claimed", "funded", "closed", "endTime"]];
    for (const id of campaignIds) {
      const c = await readContract(wagmiConfig, {
        address: net.distributor,
        abi: tokenDistributorAbi,
        functionName: "campaignOf",
        args: [id],
      });
      rows.push([
        id.toString(),
        c.token,
        formatUnits(c.totalAmount, TUSD8_DECIMALS),
        formatUnits(c.claimedAmount, TUSD8_DECIMALS),
        String(c.funded),
        String(c.closed),
        new Date(Number(c.endTime) * 1000).toISOString(),
      ]);
    }
    downloadCsv(`bizpay-distribute-${Date.now()}.csv`, rows);
    setNote(`Exported ${campaignIds.length} campaigns.`);
  }

  return (
    <DashPage>
      <DashHeader
        eyebrow="Export"
        title="Export & reconciliation"
        lead="Download CSV snapshots of on-chain agreements, vault payouts, payroll runs, and distribution campaigns."
      />
      <DashPanel title="Snapshots">
        <div className="dash-panel-body">
          <NetworkGate>
            <div className="row-actions" style={{ flexWrap: "wrap" }}>
              <button type="button" className="btn primary" onClick={() => void exportAgreements()}>
                Export agreements ({agreementIds?.length ?? 0})
              </button>
              <button type="button" className="btn secondary" onClick={() => void exportPayouts()}>
                Export payouts ({payoutIds?.length ?? 0})
              </button>
              <button type="button" className="btn secondary" onClick={() => void exportRuns()}>
                Export payroll ({runIds?.length ?? 0})
              </button>
              <button type="button" className="btn secondary" onClick={() => void exportCampaigns()}>
                Export campaigns ({campaignIds?.length ?? 0})
              </button>
            </div>
            {note && <div className="callout" style={{ marginTop: 16 }}>{note}</div>}
          </NetworkGate>
        </div>
      </DashPanel>
    </DashPage>
  );
}
