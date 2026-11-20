"use client";

import { orgVaultAbi } from "@aevum-kit/aevum";
import { useState } from "react";
import { isAddress, type Address, type Hex } from "viem";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";
import { DashHeader, DashPage, DashPanel } from "@/components/dash";
import { NetworkGate } from "@/components/NetworkGate";
import { explain } from "@/lib/errors";
import { useNetwork } from "@/lib/network";
import { wagmiConfig } from "@/lib/wagmi";

export default function RolesPage() {
  const { address } = useAccount();
  const { net } = useNetwork();
  const { writeContractAsync, isPending } = useWriteContract();
  const [account, setAccount] = useState("");
  const [roleKey, setRoleKey] = useState<"PAYER" | "APPROVER" | "VIEWER">("APPROVER");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const { data: payerRole } = useReadContract({
    address: net.vault,
    abi: orgVaultAbi,
    functionName: "PAYER_ROLE",
    query: { enabled: Boolean(net.vault) },
  });
  const { data: approverRole } = useReadContract({
    address: net.vault,
    abi: orgVaultAbi,
    functionName: "APPROVER_ROLE",
    query: { enabled: Boolean(net.vault) },
  });
  const { data: viewerRole } = useReadContract({
    address: net.vault,
    abi: orgVaultAbi,
    functionName: "VIEWER_ROLE",
    query: { enabled: Boolean(net.vault) },
  });

  const roleBytes =
    roleKey === "PAYER" ? payerRole : roleKey === "APPROVER" ? approverRole : viewerRole;

  const { data: orgRole } = useReadContract({
    address: net.vault,
    abi: orgVaultAbi,
    functionName: "orgRole",
    args: address && roleBytes ? [address, roleBytes] : undefined,
    query: { enabled: Boolean(net.vault && address && roleBytes) },
  });

  const { data: hasRole } = useReadContract({
    address: net.vault,
    abi: orgVaultAbi,
    functionName: "hasRole",
    args:
      orgRole && isAddress(account)
        ? [orgRole, account as Address]
        : undefined,
    query: { enabled: Boolean(net.vault && orgRole && isAddress(account)) },
  });

  async function bootstrap() {
    if (!net.vault || !address) return;
    try {
      const hash = await writeContractAsync({
        address: net.vault,
        abi: orgVaultAbi,
        functionName: "bootstrapOrg",
        args: [address],
      });
      setNote("Bootstrapping…");
      await waitForTransactionReceipt(wagmiConfig, { hash });
      setNote("You are org ADMIN / PAYER / APPROVER / VIEWER.");
    } catch (e) {
      setError(explain(e));
    }
  }

  async function grant(grant: boolean) {
    if (!net.vault || !address || !roleBytes || !isAddress(account)) {
      setError("Enter a valid wallet address.");
      return;
    }
    setError(null);
    try {
      const hash = await writeContractAsync({
        address: net.vault,
        abi: orgVaultAbi,
        functionName: grant ? "grantOrgRole" : "revokeOrgRole",
        args: [address, roleBytes as Hex, account as Address],
      });
      setNote(grant ? "Granting…" : "Revoking…");
      await waitForTransactionReceipt(wagmiConfig, { hash });
      setNote(grant ? "Role granted." : "Role revoked.");
    } catch (e) {
      setError(explain(e));
      setNote(null);
    }
  }

  return (
    <DashPage>
      <DashHeader
        eyebrow="Roles"
        title="Org roles"
        lead="On-chain ADMIN / PAYER / APPROVER / VIEWER for your vault. Multi-approver thresholds live in Controls."
      />
      <DashPanel title="Access control">
        <div className="dash-panel-body">
          <NetworkGate>
            {!net.vault ? (
              <div className="callout warn">Vault not configured.</div>
            ) : (
              <>
                <div className="row-actions" style={{ marginBottom: 16 }}>
                  <button type="button" className="btn secondary" disabled={isPending} onClick={() => void bootstrap()}>
                    Bootstrap my org
                  </button>
                </div>
                <div className="form-grid two">
                  <label className="field">
                    Wallet
                    <input value={account} onChange={(e) => setAccount(e.target.value)} placeholder="0x…" />
                  </label>
                  <label className="field">
                    Role
                    <select value={roleKey} onChange={(e) => setRoleKey(e.target.value as typeof roleKey)}>
                      <option value="PAYER">PAYER</option>
                      <option value="APPROVER">APPROVER</option>
                      <option value="VIEWER">VIEWER</option>
                    </select>
                  </label>
                </div>
                {isAddress(account) && (
                  <p className="meta" style={{ marginBottom: 12 }}>
                    Current: {hasRole ? "has role" : "does not have role"}
                  </p>
                )}
                <div className="row-actions">
                  <button type="button" className="btn primary" disabled={isPending} onClick={() => void grant(true)}>
                    Grant role
                  </button>
                  <button type="button" className="btn secondary" disabled={isPending} onClick={() => void grant(false)}>
                    Revoke role
                  </button>
                </div>
                {error && <div className="callout bad">{error}</div>}
                {note && <div className="callout">{note}</div>}
              </>
            )}
          </NetworkGate>
        </div>
      </DashPanel>
    </DashPage>
  );
}
