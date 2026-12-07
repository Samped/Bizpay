import type { Address, Hex } from "viem";
import type { RecipientRow } from "@/lib/bizpay";

export type ClaimPackKind = "distribute" | "payroll";

export type ClaimAllocation = {
  address: Address;
  amount: string;
  proof: Hex[];
};

export type ClaimPack = {
  kind: ClaimPackKind;
  id: string;
  chainId: number;
  token: Address;
  createdAt: string;
  allocations: ClaimAllocation[];
};

const PREFIX = "bizpay:claimpack:";

function storageKey(kind: ClaimPackKind, id: string | number | bigint) {
  return `${PREFIX}${kind}:${id.toString()}`;
}

export function buildClaimPack(input: {
  kind: ClaimPackKind;
  id: bigint | number | string;
  chainId: number;
  token: Address;
  recipients: RecipientRow[];
  proofs: Hex[][];
}): ClaimPack {
  return {
    kind: input.kind,
    id: input.id.toString(),
    chainId: input.chainId,
    token: input.token,
    createdAt: new Date().toISOString(),
    allocations: input.recipients.map((r, i) => ({
      address: r.address,
      amount: r.amount,
      proof: input.proofs[i] || [],
    })),
  };
}

export function saveClaimPack(pack: ClaimPack) {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(storageKey(pack.kind, pack.id), JSON.stringify(pack));
}

export function loadClaimPack(kind: ClaimPackKind, id: string | number | bigint): ClaimPack | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(storageKey(kind, id));
    if (!raw) return null;
    return normalizePack(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function listClaimPacks(): ClaimPack[] {
  if (typeof localStorage === "undefined") return [];
  const out: ClaimPack[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(PREFIX)) continue;
    try {
      const pack = normalizePack(JSON.parse(localStorage.getItem(key) || ""));
      if (pack) out.push(pack);
    } catch {
      /* skip */
    }
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function downloadClaimPack(pack: ClaimPack) {
  const blob = new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bizpay-${pack.kind}-${pack.id}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseClaimPackFile(text: string): ClaimPack {
  const pack = normalizePack(JSON.parse(text));
  if (!pack) throw new Error("Invalid claim pack");
  return pack;
}

export function persistAndDownloadClaimPack(pack: ClaimPack) {
  saveClaimPack(pack);
  downloadClaimPack(pack);
}

export function allocationsForWallet(pack: ClaimPack, wallet: string | undefined): ClaimAllocation[] {
  if (!wallet) return [];
  const w = wallet.toLowerCase();
  return pack.allocations.filter((a) => a.address.toLowerCase() === w);
}

function normalizePack(raw: unknown): ClaimPack | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Partial<ClaimPack>;
  if (p.kind !== "distribute" && p.kind !== "payroll") return null;
  if (!p.id || !Array.isArray(p.allocations)) return null;
  return {
    kind: p.kind,
    id: String(p.id),
    chainId: Number(p.chainId) || 0,
    token: (p.token || "0x0000000000000000000000000000000000000000") as Address,
    createdAt: p.createdAt || new Date().toISOString(),
    allocations: p.allocations.map((a) => ({
      address: a.address as Address,
      amount: String(a.amount),
      proof: (a.proof || []) as Hex[],
    })),
  };
}
