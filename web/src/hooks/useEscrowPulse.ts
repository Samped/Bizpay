"use client";

import { AgreementStatus, bizpayEscrowAbi, TUSD8_DECIMALS } from "@aevum-kit/aevum";
import { useEffect, useMemo, useState } from "react";
import { formatUnits, type Address } from "viem";
import { useAccount, usePublicClient, useReadContract } from "wagmi";
import { useNetwork } from "@/lib/network";

export type PulseAgreement = {
  id: bigint;
  status: number;
  amount: bigint;
  buyer: Address;
  supplier: Address;
  approver: Address;
  role: "buyer" | "supplier" | "approver";
};

export function useEscrowPulse() {
  const { address } = useAccount();
  const { net } = useNetwork();
  const client = usePublicClient({ chainId: net.chain.id });
  const [items, setItems] = useState<PulseAgreement[]>([]);
  const [loading, setLoading] = useState(false);

  const { data: ids, refetch } = useReadContract({
    address: net.escrow,
    abi: bizpayEscrowAbi,
    functionName: "agreementsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.escrow && address) },
  });

  useEffect(() => {
    if (!client || !net.escrow || !address || !ids?.length) {
      setItems([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const next: PulseAgreement[] = [];
        const slice = ids.slice(0, 40);
        for (const id of slice) {
          const a = await client.readContract({
            address: net.escrow!,
            abi: bizpayEscrowAbi,
            functionName: "agreementOf",
            args: [id],
          });
          const buyer = a.buyer.toLowerCase();
          const supplier = a.supplier.toLowerCase();
          const approver = a.approver.toLowerCase();
          const me = address.toLowerCase();
          let role: PulseAgreement["role"] = "buyer";
          if (me === supplier) role = "supplier";
          else if (me === approver) role = "approver";
          next.push({
            id,
            status: Number(a.status),
            amount: a.amount,
            buyer: a.buyer,
            supplier: a.supplier,
            approver: a.approver,
            role,
          });
        }
        if (!cancelled) setItems(next);
      } catch (e) {
        console.error("[pulse]", e);
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, net.escrow, address, ids]);

  const pulse = useMemo(() => {
    const awaiting = items.filter((i) => i.status === AgreementStatus.AwaitingSupplier).length;
    const accepted = items.filter((i) => i.status === AgreementStatus.Accepted).length;
    const funded = items.filter((i) => i.status === AgreementStatus.Funded).length;
    const released = items.filter((i) => i.status === AgreementStatus.Released).length;
    const openAmount = items
      .filter(
        (i) =>
          i.status === AgreementStatus.AwaitingSupplier ||
          i.status === AgreementStatus.Accepted ||
          i.status === AgreementStatus.Funded,
      )
      .reduce((sum, i) => sum + i.amount, 0n);
    const needsAuth = items.filter(
      (i) => i.status === AgreementStatus.Funded && i.role === "approver",
    );
    const needsAccept = items.filter(
      (i) => i.status === AgreementStatus.AwaitingSupplier && i.role === "supplier",
    );
    const needsFund = items.filter(
      (i) => i.status === AgreementStatus.Accepted && i.role === "buyer",
    );
    return {
      awaiting,
      accepted,
      funded,
      released,
      openAmount,
      openDisplay: formatUnits(openAmount, TUSD8_DECIMALS),
      needsAuth,
      needsAccept,
      needsFund,
      attention: needsAuth.length + needsAccept.length + needsFund.length,
    };
  }, [items]);

  return { loading, items, pulse, refetch, hasWallet: Boolean(address), hasEscrow: Boolean(net.escrow) };
}
