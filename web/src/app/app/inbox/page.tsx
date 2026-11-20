"use client";

import { AgreementStatus, bizpayEscrowAbi, TUSD8_DECIMALS } from "@aevum-kit/aevum";
import Link from "next/link";
import { formatUnits } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { DashHeader, DashPage, DashPanel } from "@/components/dash";
import { NetworkGate } from "@/components/NetworkGate";
import { statusLabel, statusTone } from "@/lib/bizpay";
import { useNetwork } from "@/lib/network";

export default function InboxPage() {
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
        eyebrow="Inbox"
        title="Counterparty inbox"
        lead="Agreements where you are a party. Accept or decline as counterparty."
      />
      <DashPanel title="Your agreements">
        <NetworkGate>
          {!ids?.length ? (
            <div className="dash-empty">No agreements for this wallet yet.</div>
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
