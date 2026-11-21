import { keccak256, encodeAbiParameters, parseAbiParameters, stringToHex, type Hex, type Address } from "viem";
import { AgreementStatus, type AgreementStatusCode } from "@aevum-kit/aevum";

export function paymentRefBytes(ref: string): Hex {
  return keccak256(stringToHex(ref.trim()));
}

/** @deprecated use paymentRefBytes */
export const invoiceIdBytes = paymentRefBytes;

/** Bizpay-issued payment ref, e.g. BPY-20260507-A3F9 */
export function generatePaymentRef(prefix = "BPY"): string {
  const d = new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  const rand =
    typeof crypto !== "undefined" && "getRandomValues" in crypto
      ? Array.from(crypto.getRandomValues(new Uint8Array(2)), (b) =>
          b.toString(16).padStart(2, "0").toUpperCase(),
        ).join("")
      : Math.floor(Math.random() * 0xffff)
          .toString(16)
          .padStart(4, "0")
          .toUpperCase();
  return `${prefix}-${y}${m}${day}-${rand}`;
}

/** @deprecated use generatePaymentRef */
export const generateInvoiceId = generatePaymentRef;

export function hashText(value: string): Hex {
  return keccak256(stringToHex(value.trim() || " "));
}

/** OpenZeppelin-compatible double-hashed leaf for (account, amount). */
export function merkleLeaf(account: Address, amount: bigint): Hex {
  const inner = keccak256(
    encodeAbiParameters(parseAbiParameters("address, uint256"), [account, amount]),
  );
  return keccak256(inner);
}

/** Build a sorted-pair Merkle tree (OZ MerkleProof.verify compatible). */
export function buildMerkleTree(leaves: Hex[]): { root: Hex; proofs: Hex[][] } {
  if (leaves.length === 0) {
    return { root: (`0x${"00".repeat(32)}` as Hex), proofs: [] };
  }
  const layers: Hex[][] = [leaves.map((l) => l.toLowerCase() as Hex)];
  while (layers[layers.length - 1].length > 1) {
    const prev = layers[layers.length - 1];
    const next: Hex[] = [];
    for (let i = 0; i < prev.length; i += 2) {
      if (i + 1 === prev.length) {
        next.push(prev[i]);
      } else {
        next.push(hashPair(prev[i], prev[i + 1]));
      }
    }
    layers.push(next);
  }
  const root = layers[layers.length - 1][0];
  const proofs = leaves.map((_, index) => {
    const proof: Hex[] = [];
    let idx = index;
    for (let layer = 0; layer < layers.length - 1; layer++) {
      const current = layers[layer];
      const pairIndex = idx % 2 === 0 ? idx + 1 : idx - 1;
      if (pairIndex < current.length) {
        proof.push(current[pairIndex]);
      }
      idx = Math.floor(idx / 2);
    }
    return proof;
  });
  return { root, proofs };
}

function hashPair(a: Hex, b: Hex): Hex {
  const [left, right] = BigInt(a) < BigInt(b) ? [a, b] : [b, a];
  return keccak256(`0x${left.slice(2)}${right.slice(2)}` as Hex);
}

export function statusLabel(status: number | bigint): string {
  const s = Number(status) as AgreementStatusCode;
  switch (s) {
    case AgreementStatus.AwaitingSupplier:
      return "Awaiting counterparty";
    case AgreementStatus.Accepted:
      return "Accepted";
    case AgreementStatus.Funded:
      return "Funded — needs authorization";
    case AgreementStatus.Released:
      return "Released";
    case AgreementStatus.Declined:
      return "Declined";
    case AgreementStatus.Cancelled:
      return "Cancelled";
    case AgreementStatus.Refunded:
      return "Refunded";
    default:
      return "Unknown";
  }
}

export function statusTone(status: number | bigint): "good" | "warn" | "bad" | "info" {
  const s = Number(status);
  if (s === AgreementStatus.Released) return "good";
  if (s === AgreementStatus.Funded || s === AgreementStatus.Accepted || s === AgreementStatus.AwaitingSupplier)
    return "warn";
  if (s === AgreementStatus.Declined || s === AgreementStatus.Cancelled || s === AgreementStatus.Refunded)
    return "bad";
  return "info";
}

export function payoutStatusLabel(status: number): string {
  switch (status) {
    case 1:
      return "Proposed";
    case 2:
      return "Authorized";
    case 3:
      return "Executed";
    case 4:
      return "Cancelled";
    default:
      return "Unknown";
  }
}

export function batchStatusLabel(status: number): string {
  switch (status) {
    case 1:
      return "Created";
    case 2:
      return "Funded";
    case 3:
      return "Authorized";
    case 4:
      return "Closed";
    case 5:
      return "Cancelled";
    default:
      return "Unknown";
  }
}

export type RecipientRow = { address: Address; amount: string };

/** Legacy extract API shape (assistive only — not a product path). */
export type ExtractedInvoice = {
  supplierName: string;
  supplierAddress: string;
  invoiceId: string;
  amount: string;
  currency: string;
  dueDate: string;
  description: string;
  confidence: number;
  warnings: string[];
  source: "llm" | "demo";
};
// tune-22
