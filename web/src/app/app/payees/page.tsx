"use client";

import { PayeeKind, payeeRegistryAbi } from "@aevum-kit/aevum";
import { useState } from "react";
import { isAddress, type Address } from "viem";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";
import { DashHeader, DashPage, DashPanel } from "@/components/dash";
import { NetworkGate } from "@/components/NetworkGate";
import { explain } from "@/lib/errors";
import { useNetwork } from "@/lib/network";
import { wagmiConfig } from "@/lib/wagmi";

const kindLabel = ["Vendor", "Employee", "Recipient"] as const;

export default function PayeesPage() {
  const { address } = useAccount();
  const { net } = useNetwork();
  const { writeContractAsync, isPending } = useWriteContract();
  const [name, setName] = useState("");
  const [uri, setUri] = useState("");
  const [kind, setKind] = useState<number>(PayeeKind.Vendor);
  const [allowAddr, setAllowAddr] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const { data: registered, refetch } = useReadContract({
    address: net.registry,
    abi: payeeRegistryAbi,
    functionName: "isRegistered",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.registry && address) },
  });

  const { data: payee } = useReadContract({
    address: net.registry,
    abi: payeeRegistryAbi,
    functionName: "payeeOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.registry && address && registered) },
  });

  const { data: allowMode, refetch: refetchMode } = useReadContract({
    address: net.registry,
    abi: payeeRegistryAbi,
    functionName: "orgUsesAllowlist",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.registry && address) },
  });

  async function register() {
    if (!net.registry) return;
    setError(null);
    try {
      const hash = await writeContractAsync({
        address: net.registry,
        abi: payeeRegistryAbi,
        functionName: "register",
        args: [name.trim(), uri.trim(), kind],
      });
      setNote("Confirm in wallet…");
      await waitForTransactionReceipt(wagmiConfig, { hash });
      setNote("Payee profile saved.");
      await refetch();
    } catch (e) {
      setError(explain(e));
      setNote(null);
    }
  }

  async function toggleAllowlist(enabled: boolean) {
    if (!net.registry) return;
    try {
      const hash = await writeContractAsync({
        address: net.registry,
        abi: payeeRegistryAbi,
        functionName: "setAllowlistMode",
        args: [enabled],
      });
      await waitForTransactionReceipt(wagmiConfig, { hash });
      await refetchMode();
      setNote(enabled ? "Allowlist enabled." : "Allowlist disabled.");
    } catch (e) {
      setError(explain(e));
    }
  }

  async function allowPayee() {
    if (!net.registry || !isAddress(allowAddr)) {
      setError("Enter a valid payee address.");
      return;
    }
    try {
      const hash = await writeContractAsync({
        address: net.registry,
        abi: payeeRegistryAbi,
        functionName: "setPayeeAllowed",
        args: [allowAddr as Address, true],
      });
      await waitForTransactionReceipt(wagmiConfig, { hash });
      setNote(`Allowed ${allowAddr.slice(0, 10)}…`);
      setAllowAddr("");
    } catch (e) {
      setError(explain(e));
    }
  }

  return (
    <DashPage>
      <DashHeader
        eyebrow="Payees"
        title="Payee registry"
        lead="Register as Vendor, Employee, or Recipient. Optionally enforce an org allowlist for vault payouts."
      />
      <DashPanel title="Profile">
        <div className="dash-panel-body">
          <NetworkGate>
            {registered && payee && (
              <div className="callout" style={{ marginBottom: 16 }}>
                Registered as <strong>{payee.displayName}</strong> · {kindLabel[Number(payee.kind)] ?? "—"}
              </div>
            )}
            <div className="form-grid two">
              <label className="field">
                Display name
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Acme Logistics" />
              </label>
              <label className="field">
                Kind
                <select value={kind} onChange={(e) => setKind(Number(e.target.value))}>
                  <option value={PayeeKind.Vendor}>Vendor</option>
                  <option value={PayeeKind.Employee}>Employee</option>
                  <option value={PayeeKind.Recipient}>Recipient</option>
                </select>
              </label>
              <label className="field">
                Metadata URI (optional)
                <input value={uri} onChange={(e) => setUri(e.target.value)} placeholder="https://…" />
              </label>
            </div>
            <div className="row-actions">
              <button
                type="button"
                className="btn primary"
                disabled={isPending || !name.trim()}
                onClick={() => void register()}
              >
                {isPending ? "Saving…" : registered ? "Update profile" : "Register payee"}
              </button>
            </div>

            <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "24px 0" }} />

            <h3 className="dash-subhead">Org allowlist</h3>
            <p className="meta" style={{ marginBottom: 12 }}>
              Mode: {allowMode ? "enforced" : "open"}
            </p>
            <div className="row-actions">
              <button type="button" className="btn secondary" disabled={isPending} onClick={() => void toggleAllowlist(true)}>
                Enable allowlist
              </button>
              <button type="button" className="btn secondary" disabled={isPending} onClick={() => void toggleAllowlist(false)}>
                Disable allowlist
              </button>
            </div>
            <div className="form-grid two" style={{ marginTop: 12 }}>
              <label className="field">
                Allow payee wallet
                <input value={allowAddr} onChange={(e) => setAllowAddr(e.target.value)} placeholder="0x…" />
              </label>
            </div>
            <div className="row-actions">
              <button type="button" className="btn secondary" disabled={isPending} onClick={() => void allowPayee()}>
                Add to allowlist
              </button>
            </div>

            {error && <div className="callout bad">{error}</div>}
            {note && <div className="callout">{note}</div>}
          </NetworkGate>
        </div>
      </DashPanel>
    </DashPage>
  );
}
