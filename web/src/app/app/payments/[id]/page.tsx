"use client";

import {
  AgreementStatus,
  addressUrl,
  bizpayEscrowAbi,
  erc20Abi,
  payeeRegistryAbi,
  TUSD8_ADDRESS,
  TUSD8_DECIMALS,
  txUrl,
} from "@aevum-kit/aevum";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { formatUnits, type Hex } from "viem";
import { useAccount, useReadContract, useWriteContract } from "wagmi";
import { waitForTransactionReceipt } from "wagmi/actions";
import { DashHeader, DashPage, DashPanel, DashStatus } from "@/components/dash";
import { NetworkGate } from "@/components/NetworkGate";
import { statusLabel, statusTone } from "@/lib/bizpay";
import { explain } from "@/lib/errors";
import { useNetwork } from "@/lib/network";
import { wagmiConfig } from "@/lib/wagmi";

function toneFromStatus(status: number): "ok" | "wait" | "bad" | "neutral" {
  const t = statusTone(status);
  if (t === "good") return "ok";
  if (t === "warn") return "wait";
  if (t === "bad") return "bad";
  return "neutral";
}

export default function PaymentDetailPage() {
  const params = useParams<{ id: string }>();
  const id = BigInt(params.id || "0");
  const { address } = useAccount();
  const { net } = useNetwork();
  const { writeContractAsync, isPending } = useWriteContract();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [lastTx, setLastTx] = useState<Hex | null>(null);

  const { data: agreement, refetch } = useReadContract({
    address: net.escrow,
    abi: bizpayEscrowAbi,
    functionName: "agreementOf",
    args: [id],
    query: { enabled: Boolean(net.escrow) && id > 0n },
  });

  const { data: payeeRegistered } = useReadContract({
    address: net.registry,
    abi: payeeRegistryAbi,
    functionName: "isRegistered",
    args: agreement ? [agreement.supplier] : undefined,
    query: {
      enabled: Boolean(net.registry && agreement?.requirePayeeConfirmation && agreement.supplier),
    },
  });

  async function run(label: string, fn: () => Promise<Hex>) {
    setError(null);
    setNote(`${label} — confirm in wallet…`);
    try {
      const hash = await fn();
      setLastTx(hash);
      setNote("Waiting for confirmation…");
      await waitForTransactionReceipt(wagmiConfig, { hash });
      setNote("Confirmed.");
      await refetch();
    } catch (e) {
      setError(explain(e));
      setNote(null);
    }
  }

  if (!agreement || agreement.buyer === "0x0000000000000000000000000000000000000000") {
    return (
      <DashPage>
        <DashHeader eyebrow="Agreement" title={`Payment #${params.id}`} />
        <DashPanel>
          <div className="dash-empty">
            Agreement not found on this network.{" "}
            <Link href="/app/agreements">Create an agreement</Link>
          </div>
        </DashPanel>
      </DashPage>
    );
  }

  const status = Number(agreement.status);
  const isBuyer = address?.toLowerCase() === agreement.buyer.toLowerCase();
  const isSupplier = address?.toLowerCase() === agreement.supplier.toLowerCase();
  const isApprover = address?.toLowerCase() === agreement.approver.toLowerCase();
  const canFund =
    isBuyer &&
    (status === AgreementStatus.Accepted || status === AgreementStatus.AwaitingSupplier);
  const needsPayee =
    agreement.requirePayeeConfirmation && payeeRegistered === false && status === AgreementStatus.Funded;
  const token = TUSD8_ADDRESS;

  return (
    <DashPage>
      <DashHeader
        eyebrow="Agreement"
        title={`Payment #${id.toString()}`}
        lead="Fund escrow with tUSD8, then the approver wallet authorizes release to the counterparty."
        actions={<DashStatus tone={toneFromStatus(status)}>{statusLabel(status)}</DashStatus>}
      />
      <DashPanel title="Details">
        <div className="dash-panel-body">
        <dl className="kv">
          <dt>Amount</dt>
          <dd className="num">{formatUnits(agreement.amount, TUSD8_DECIMALS)} tUSD8</dd>
          <dt>Buyer</dt>
          <dd className="mono">{agreement.buyer}</dd>
          <dt>Counterparty</dt>
          <dd className="mono">{agreement.supplier}</dd>
          <dt>Approver</dt>
          <dd className="mono">{agreement.approver}</dd>
          <dt>Payment ref (hash)</dt>
          <dd className="mono">{agreement.paymentRef}</dd>
          <dt>Document hash</dt>
          <dd className="mono">{agreement.documentHash}</dd>
          <dt>Expires</dt>
          <dd>{new Date(Number(agreement.expiresAt) * 1000).toLocaleString()}</dd>
          <dt>Payee confirm</dt>
          <dd>{agreement.requirePayeeConfirmation ? "Required" : "Off"}</dd>
        </dl>

        {status === AgreementStatus.Funded && !isApprover && address && (
          <div className="callout warn" style={{ marginTop: 16 }}>
            Connect the approver wallet (<span className="mono">{agreement.approver}</span>) to
            authorize & release.
          </div>
        )}

        {needsPayee && (
          <div className="callout warn" style={{ marginTop: 16 }}>
            This agreement requires the counterparty to be registered as a payee before release.{" "}
            <Link href="/app/payees">Register payee</Link>
          </div>
        )}

        <NetworkGate>
          <div className="row-actions" style={{ marginTop: 20 }}>
            {isSupplier && status === AgreementStatus.AwaitingSupplier && (
              <>
                <button
                  type="button"
                  className="btn primary"
                  disabled={isPending}
                  onClick={() =>
                    void run("Accept", () =>
                      writeContractAsync({
                        address: net.escrow!,
                        abi: bizpayEscrowAbi,
                        functionName: "accept",
                        args: [id],
                      }),
                    )
                  }
                >
                  Accept agreement
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={isPending}
                  onClick={() =>
                    void run("Decline", () =>
                      writeContractAsync({
                        address: net.escrow!,
                        abi: bizpayEscrowAbi,
                        functionName: "decline",
                        args: [id],
                      }),
                    )
                  }
                >
                  Decline
                </button>
              </>
            )}

            {canFund && (
              <button
                type="button"
                className="btn primary"
                disabled={isPending}
                onClick={() =>
                  void run("Approve + fund", async () => {
                    const tokenAddr = (await (async () => {
                      const { readContract } = await import("wagmi/actions");
                      return readContract(wagmiConfig, {
                        address: net.escrow!,
                        abi: bizpayEscrowAbi,
                        functionName: "token",
                      });
                    })()) as `0x${string}`;
                    const approveHash = await writeContractAsync({
                      address: tokenAddr,
                      abi: erc20Abi,
                      functionName: "approve",
                      args: [net.escrow!, agreement.amount],
                    });
                    await waitForTransactionReceipt(wagmiConfig, { hash: approveHash });
                    return writeContractAsync({
                      address: net.escrow!,
                      abi: bizpayEscrowAbi,
                      functionName: "fund",
                      args: [id],
                    });
                  })
                }
              >
                Fund escrow
              </button>
            )}

            {isApprover && status === AgreementStatus.Funded && (
              <button
                type="button"
                className="btn primary"
                disabled={isPending || needsPayee}
                onClick={() =>
                  void run("Authorize release", () =>
                    writeContractAsync({
                      address: net.escrow!,
                      abi: bizpayEscrowAbi,
                      functionName: "authorizeAndRelease",
                      args: [id],
                    }),
                  )
                }
              >
                Authorize & release
              </button>
            )}

            {isBuyer &&
              (status === AgreementStatus.AwaitingSupplier || status === AgreementStatus.Accepted) && (
                <button
                  type="button"
                  className="btn ghost"
                  disabled={isPending}
                  onClick={() =>
                    void run("Cancel", () =>
                      writeContractAsync({
                        address: net.escrow!,
                        abi: bizpayEscrowAbi,
                        functionName: "cancel",
                        args: [id],
                      }),
                    )
                  }
                >
                  Cancel
                </button>
              )}

            {status === AgreementStatus.Funded && (
              <button
                type="button"
                className="btn secondary"
                disabled={isPending}
                onClick={() =>
                  void run("Refund expired", () =>
                    writeContractAsync({
                      address: net.escrow!,
                      abi: bizpayEscrowAbi,
                      functionName: "refundExpired",
                      args: [id],
                    }),
                  )
                }
              >
                Refund if expired
              </button>
            )}
          </div>
        </NetworkGate>

        {error && <div className="callout bad" style={{ marginTop: 14 }}>{error}</div>}
        {note && <div className="callout" style={{ marginTop: 14 }}>{note}</div>}
        {lastTx && net.hasExplorer && (
          <p style={{ marginTop: 12 }}>
            <a className="tx-link" href={txUrl(lastTx)} target="_blank" rel="noreferrer">
              View transaction
            </a>
          </p>
        )}
        {net.hasExplorer && (
          <p style={{ marginTop: 8 }}>
            <a href={addressUrl(net.escrow!)} target="_blank" rel="noreferrer">
              Escrow on explorer
            </a>
            {token ? (
              <>
                {" · "}
                <a href={addressUrl(token)} target="_blank" rel="noreferrer">
                  tUSD8
                </a>
              </>
            ) : null}
          </p>
        )}
        </div>
      </DashPanel>
    </DashPage>
  );
}
