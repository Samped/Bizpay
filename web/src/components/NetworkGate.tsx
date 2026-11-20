"use client";

import type { ReactNode } from "react";
import { useAccount } from "wagmi";
import { useNetwork } from "@/lib/network";

export function NetworkGate({ children }: { children: ReactNode }) {
  const { isConnected, chainId } = useAccount();
  const { net, select } = useNetwork();

  if (!isConnected) {
    return (
      <div className="callout warn">
        Connect a wallet to continue. Use separate buyer, supplier, and approver accounts for the demo.
      </div>
    );
  }

  if (chainId !== net.chain.id) {
    return (
      <div className="callout bad">
        <div className="stack">
          <span>
            Switch to <strong>{net.chain.name}</strong> (chain {net.chain.id}) before signing.
          </span>
          <button type="button" className="btn warn small" onClick={() => select(net.key)}>
            Switch network
          </button>
        </div>
      </div>
    );
  }

  if (!net.escrow || !net.registry) {
    return (
      <div className="callout warn">
        Contracts are not configured for <strong>{net.label}</strong>. Deploy with{" "}
        <code>make deploy-aevum</code>, then set <code>NEXT_PUBLIC_ESCROW_AEVUM</code> and{" "}
        <code>NEXT_PUBLIC_REGISTRY_AEVUM</code> in <code>web/.env.local</code>.
      </div>
    );
  }

  return <>{children}</>;
}
