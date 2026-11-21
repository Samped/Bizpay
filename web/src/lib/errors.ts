import { BaseError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";

/** Turns wallet / RPC / revert errors into one sentence a user can act on. */
export function explain(error: unknown): string {
  if (!(error instanceof Error)) return "Something went wrong. Try again.";
  const dup = /same RPC endpoint as existing network for chain \w+ \('([^']*)'\)/.exec(fullMessage(error));
  if (dup) {
    return `Your wallet already has a network ("${dup[1]}") using the same RPC address. Edit or remove that network in your wallet, then try again.`;
  }
  if (error instanceof BaseError) {
    if (error.walk((e) => e instanceof UserRejectedRequestError)) {
      return "You cancelled the request in your wallet. Nothing was sent.";
    }
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError) {
      const name = revert.data?.errorName;
      if (name === "DuplicateInvoice" || name === "DuplicatePayment") {
        return "This payment reference was already used for this payee and amount. Cancel the old one or use a new reference.";
      }
      if (name === "DualApprovalRequired") {
        return "This payout needs a second approver before it can execute.";
      }
      if (name === "InsufficientBalance") {
        return "Org vault balance is too low. Deposit more tUSD8 first.";
      }
      if (name === "PayeeNotAllowed") {
        return "Payee is not on your org allowlist. Add them under Payees.";
      }
      if (name === "InvalidProof" || name === "AlreadyClaimed") {
        return "Claim failed — invalid proof or already claimed.";
      }
      if (name === "ExceedsPaymentCap") {
        return "Amount exceeds your per-payment cap. Raise the cap in Controls, or lower the amount.";
      }
      if (name === "ExceedsSpendCap") {
        return "This payment would exceed your rolling spend cap. Raise the cap or wait for the period to reset.";
      }
      if (name === "PayeeNotRegistered") {
        return "Supplier must register a payee profile before release. Ask them to open Payee profile.";
      }
      if (name === "NotBuyer") return "Only the buyer wallet can do this.";
      if (name === "NotSupplier") return "Only the named supplier wallet can do this.";
      if (name === "NotApprover") return "Only the designated approver can authorize release.";
      if (name === "BadStatus") return "This payment is not in the right state for that action.";
      if (name === "NotExpired") return "Escrow has not expired yet, so it cannot be refunded.";
      if (name === "StillActive") return "Funded escrow cannot be cancelled. Wait for expiry refund or authorize release.";
      if (name === "ZeroAmount") return "The amount must be more than zero.";
      if (name === "InvalidExpiry") return "Expiry must be in the future.";
      if (name === "EmptyInvoiceId" || name === "EmptyPaymentRef") return "Payment reference is required.";
      if (name === "AlreadyPaid") return "This order is already paid.";
      const reason = revert.reason ?? "";
      if (/exceeds balance|insufficient/i.test(reason)) return "Not enough tUSD8 in your wallet.";
      if (/allowance/i.test(reason)) return "Token approval is too low. Approve again.";
      if (reason) return reason;
    }
    if (/insufficient funds/i.test(error.message)) {
      return "Not enough tQDAY for gas. Claim from the faucet.";
    }
    return error.shortMessage;
  }
  return error.message;
}

function fullMessage(error: unknown, depth = 0): string {
  if (!error || typeof error !== "object" || depth > 5) return "";
  const e = error as {
    message?: unknown;
    details?: unknown;
    cause?: unknown;
    data?: { cause?: unknown; message?: unknown };
  };
  return [e.message, e.details, e.data?.message, fullMessage(e.cause, depth + 1), fullMessage(e.data?.cause, depth + 1)]
    .filter((m) => typeof m === "string" && m)
    .join(" | ");
}
