"use client";

import { AgreementStatus, bizpayEscrowAbi, TUSD8_DECIMALS } from "@aevum-kit/aevum";
import Link from "next/link";
import { formatUnits } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { DashHeader, DashPage, DashPanel } from "@/components/dash";
import { NetworkGate } from "@/components/NetworkGate";
import { statusLabel, statusTone } from "@/lib/bizpay";
import { useNetwork } from "@/lib/network";

export default function ApprovalsPage() {
  const { address } = useAccount();
  const { net } = useNetwork();
  const { data: ids } = useReadContract({
    address: net.escrow,
    abi: bizpayEscrowAbi,
    functionName: "agreementsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.escrow && address) },
  });

  return (
    <DashPage>
      <DashHeader
        eyebrow="Authorize"
        title="Authorization queue"
        lead="Human authorization for funded agreements. Contracts enforce — AI never moves funds."
      />
      <DashPanel title="Waiting on you">
        <NetworkGate>
          {!ids?.length ? (
            <div className="dash-empty">No agreements for this wallet.</div>
          ) : (
            <div className="list">
              {ids.map((id) => (
                <Row key={id.toString()} id={id} />
              ))}
            </div>
          )}
        </NetworkGate>
      </DashPanel>
    </DashPage>
  );
}

function Row({ id }: { id: bigint }) {
  const { address } = useAccount();
  const { net } = useNetwork();
  const { data: a } = useReadContract({
    address: net.escrow,
    abi: bizpayEscrowAbi,
    functionName: "agreementOf",
    args: [id],
  });
  if (!a || !address) return null;
  if (a.approver.toLowerCase() !== address.toLowerCase()) return null;
  const funded = Number(a.status) === AgreementStatus.Funded;

  return (
    <Link className="list-item" href={`/app/payments/${id.toString()}`}>
      <div className="stack">
        <strong>
          #{id.toString()} · {formatUnits(a.amount, TUSD8_DECIMALS)} tUSD8
        </strong>
        <span className="meta">
          Payee {a.supplier.slice(0, 8)}…{funded ? " · ready to authorize" : ""}
        </span>
      </div>
      <span className={`chip ${statusTone(a.status)}`}>{statusLabel(a.status)}</span>
    </Link>
  );
}
