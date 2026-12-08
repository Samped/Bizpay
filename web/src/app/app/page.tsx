"use client";

import { addressUrl, orgVaultAbi, TUSD8_DECIMALS } from "@aevum-kit/aevum";
import { usePrivy } from "@privy-io/react-auth";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatUnits } from "viem";
import { useAccount, useReadContract } from "wagmi";
import { NetworkProofClient } from "@/components/NetworkProofClient";
import { useToken } from "@/components/useToken";
import { useEscrowPulse } from "@/hooks/useEscrowPulse";
import { useTractionStats } from "@/hooks/useTractionStats";
import { readOrgProfile } from "@/lib/auth/workspace-client";
import { statusLabel } from "@/lib/bizpay";
import { useNetwork } from "@/lib/network";

function fmtCount(n: number | null | undefined): string {
  if (n == null) return "—";
  return n.toLocaleString();
}

function shortAddr(addr: string) {
  if (!addr || addr.length < 12) return addr || "—";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export default function AppOverviewPage() {
  const { user } = usePrivy();
  const { address, isConnected } = useAccount();
  const { net } = useNetwork();
  const { balance } = useToken();
  const { loading, pulse, items } = useEscrowPulse();
  const traction = useTractionStats();
  const [copied, setCopied] = useState(false);

  const org = user ? readOrgProfile(user.id) : null;
  const title = org?.legalName || org?.name || "Bizpay";
  const hasEntity = Boolean(org?.name || org?.legalName);

  const { data: vaultBal } = useReadContract({
    address: net.vault,
    abi: orgVaultAbi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.vault && address) },
  });

  const balDisplay =
    balance != null
      ? Number(formatUnits(balance, TUSD8_DECIMALS)).toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : "—";

  const vaultDisplay =
    vaultBal != null
      ? Number(formatUnits(vaultBal, TUSD8_DECIMALS)).toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : "—";

  const openDisplay = Number(pulse.openDisplay).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const queue = useMemo(() => {
    const rows: Array<{ action: string; id: string; amount: string; href: string }> = [];
    for (const a of pulse.needsAuth) {
      rows.push({
        action: "Authorize release",
        id: a.id.toString(),
        amount: `${formatUnits(a.amount, TUSD8_DECIMALS)} tUSD8`,
        href: `/app/payments/${a.id.toString()}`,
      });
    }
    for (const a of pulse.needsAccept) {
      rows.push({
        action: "Accept agreement",
        id: a.id.toString(),
        amount: `${formatUnits(a.amount, TUSD8_DECIMALS)} tUSD8`,
        href: `/app/payments/${a.id.toString()}`,
      });
    }
    for (const a of pulse.needsFund) {
      rows.push({
        action: "Fund escrow",
        id: a.id.toString(),
        amount: `${formatUnits(a.amount, TUSD8_DECIMALS)} tUSD8`,
        href: `/app/payments/${a.id.toString()}`,
      });
    }
    return rows.slice(0, 6);
  }, [pulse]);

  const recent = useMemo(
    () => [...items].sort((a, b) => (a.id < b.id ? 1 : -1)).slice(0, 5),
    [items],
  );

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const attentionCount = queue.length;

  async function copyEscrow() {
    if (!net.escrow) return;
    await navigator.clipboard.writeText(net.escrow);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }

  const kpis = [
    {
      label: "Wallet",
      value: balDisplay,
      suffix: "tUSD8",
      hint: isConnected ? "Connected" : "Connect wallet",
      href: "/app/payouts",
    },
    {
      label: "Org vault",
      value: vaultDisplay,
      suffix: "tUSD8",
      hint: "Business reserves",
      href: "/app/payouts",
    },
    {
      label: "In escrow",
      value: openDisplay,
      suffix: "tUSD8",
      hint: "Open agreements",
      href: "/app/agreements",
    },
    {
      label: "Needs action",
      value: String(attentionCount),
      hint: attentionCount ? "Review queue" : "All clear",
      href: "/app/approvals",
    },
  ] as const;

  const openAgreements =
    pulse.awaiting + pulse.accepted + pulse.funded;
  const releasedAgreements = pulse.released;

  const tractionStats = [
    {
      label: "Entities",
      value: fmtCount(
        traction.network.entities != null
          ? Math.max(traction.network.entities, hasEntity ? 1 : 0)
          : hasEntity
            ? 1
            : null,
      ),
      hint:
        traction.entitiesLoading
          ? "Scanning network…"
          : traction.network.entities != null
            ? "Active orgs on Aevum"
            : hasEntity
              ? "Your workspace"
              : "Connect to track",
      href: "/app/settings",
    },
    {
      label: "Escrow agreements",
      value: fmtCount(traction.workspace.agreements),
      hint:
        traction.network.agreements != null
          ? `${fmtCount(traction.network.agreements)} on network`
          : "Your wallet",
      href: "/app/agreements",
    },
    {
      label: "Vault payouts",
      value: fmtCount(traction.workspace.payouts),
      hint:
        traction.network.payouts != null
          ? `${fmtCount(traction.network.payouts)} on network`
          : "Your org",
      href: "/app/payouts",
    },
    {
      label: "Payroll runs",
      value: fmtCount(traction.workspace.payroll),
      hint:
        traction.network.payroll != null
          ? `${fmtCount(traction.network.payroll)} on network`
          : "Your org",
      href: "/app/payroll",
    },
    {
      label: "Distributions",
      value: fmtCount(traction.workspace.campaigns),
      hint:
        traction.network.campaigns != null
          ? `${fmtCount(traction.network.campaigns)} on network`
          : "Your campaigns",
      href: "/app/distribute",
    },
    {
      label: "Open escrow",
      value: loading ? "—" : String(openAgreements),
      hint: `${openDisplay} tUSD8 locked`,
      href: "/app/agreements",
    },
    {
      label: "Settled",
      value: loading ? "—" : String(releasedAgreements),
      hint: "Released agreements",
      href: "/app/activity",
    },
    {
      label: "Workspace volume",
      value: isConnected ? String(traction.workspaceTotal) : "—",
      hint: traction.loading ? "Syncing rails…" : "Agreements + payouts + runs",
      href: "/app/export",
    },
  ] as const;

  return (
    <div className="home">
      <header className="home-top">
        <div className="home-top-copy">
          <p className="home-greeting">
            <span className={`home-live${attentionCount ? " is-alert" : ""}`} />
            {loading
              ? "Syncing…"
              : `${greeting} · ${
                  attentionCount ? `${attentionCount} need attention` : "All clear"
                }`}
          </p>
          <h1 className="home-title">{title}</h1>
          <p className="home-lead">
            Programmable payouts on Aevum — agreements, vendors, payroll, and distributions.
          </p>
        </div>
        <div className="home-actions">
          <Link href="/app/payouts" className="home-btn home-btn-dark">
            New payout
          </Link>
          <Link href="/app/agreements" className="home-btn home-btn-line">
            New agreement
          </Link>
          <Link href="/app/payroll" className="home-btn home-btn-line">
            Run payroll
          </Link>
        </div>
      </header>

      <NetworkProofClient className="home-net-proof" href="/app/activity" />

      <section className="home-kpis">
        {kpis.map((k) => (
          <Link key={k.label} href={k.href} className="home-kpi">
            <span>{k.label}</span>
            <strong>
              {k.value}
              {"suffix" in k && k.suffix ? <small>{k.suffix}</small> : null}
            </strong>
            <em>{k.hint}</em>
          </Link>
        ))}
      </section>

      <section className="home-traction" aria-label="Traction">
        <div className="home-card-head home-traction-head">
          <div>
            <p className="home-kicker">Traction</p>
            <h2>Usage across rails</h2>
          </div>
          <Link href="/app/activity" className="home-link">
            Activity
          </Link>
        </div>
        <div className="home-traction-grid">
          {tractionStats.map((s) => (
            <Link key={s.label} href={s.href} className="home-traction-stat">
              <span>{s.label}</span>
              <strong>{s.value}</strong>
              <em>{s.hint}</em>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-board">
        <div className="home-board-main">
          <article className="home-card home-treasury">
            <div className="home-card-head">
              <div>
                <p className="home-kicker">Settlement</p>
                <h2>On-chain rails</h2>
              </div>
              <Link href="/app/payouts" className="home-btn home-btn-dark home-btn-sm">
                Deposit / pay
              </Link>
            </div>
            <div className="home-treasury-grid">
              <div className="home-treasury-primary">
                <p className="home-wallet-addr">{address ? shortAddr(address) : "—"}</p>
                <p className="home-wallet-full">
                  {address || "Connect a wallet to operate payouts"}
                </p>
                <div className="home-wallet-cta">
                  {net.escrow ? (
                    <button type="button" className="home-chip" onClick={() => void copyEscrow()}>
                      {copied ? "Copied" : "Copy escrow"}
                    </button>
                  ) : null}
                  {net.escrow ? (
                    <a
                      className="home-chip"
                      href={addressUrl(net.escrow)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Explorer
                    </a>
                  ) : null}
                  <Link className="home-chip" href="/app/controls">
                    Controls
                  </Link>
                </div>
              </div>
              <div className="home-treasury-bals">
                <div>
                  <span>Wallet</span>
                  <strong>{balDisplay}</strong>
                  <em>tUSD8</em>
                </div>
                <div>
                  <span>Vault</span>
                  <strong>{vaultDisplay}</strong>
                  <em>tUSD8</em>
                </div>
                <div>
                  <span>Network</span>
                  <strong>Aevum</strong>
                  <em>{isConnected ? "live" : "wallet off"}</em>
                </div>
                <div>
                  <span>Escrow</span>
                  <strong>{openDisplay}</strong>
                  <em>open</em>
                </div>
              </div>
            </div>
          </article>

          <article className="home-card">
            <div className="home-card-head">
              <div>
                <p className="home-kicker">Queue</p>
                <h2>Needs attention</h2>
              </div>
              <Link href="/app/approvals" className="home-link">
                Authorize
              </Link>
            </div>
            {!queue.length ? (
              <div className="home-empty">
                <p>Nothing waiting — draft a payout or agreement to begin.</p>
                <div className="home-empty-actions">
                  <Link href="/app/payouts" className="home-btn home-btn-dark home-btn-sm">
                    New payout
                  </Link>
                  <Link href="/app/agreements" className="home-btn home-btn-line home-btn-sm">
                    New agreement
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="home-due">
                {queue.map((row) => (
                  <li key={`${row.action}-${row.id}`}>
                    <Link href={row.href}>
                      <span>
                        <strong>{row.action}</strong>
                        <em>
                          #{row.id} · {row.amount}
                        </em>
                      </span>
                      <span>Open</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </div>

        <aside className="home-board-side">
          <article className="home-card">
            <div className="home-card-head">
              <div>
                <p className="home-kicker">Product</p>
                <h2>Payout rails</h2>
              </div>
            </div>
            <div className="home-shortcuts">
              <Link className="home-shortcut" href="/app/agreements">
                <span>01</span>
                <strong>Agreements</strong>
                <em>Two-sided escrow</em>
              </Link>
              <Link className="home-shortcut" href="/app/payouts">
                <span>02</span>
                <strong>Business payouts</strong>
                <em>Vault → vendor</em>
              </Link>
              <Link className="home-shortcut" href="/app/payroll">
                <span>03</span>
                <strong>Payroll</strong>
                <em>Batch employee runs</em>
              </Link>
              <Link className="home-shortcut" href="/app/distribute">
                <span>04</span>
                <strong>Distribute</strong>
                <em>Token campaigns</em>
              </Link>
              <Link className="home-shortcut" href="/app/inbox">
                <span>05</span>
                <strong>Inbox</strong>
                <em>Claims & payee view</em>
              </Link>
              <Link className="home-shortcut" href="/app/docs">
                <span>06</span>
                <strong>Docs</strong>
                <em>Enterprise handbook</em>
              </Link>
            </div>
          </article>

          <article className="home-card">
            <div className="home-card-head">
              <div>
                <p className="home-kicker">Activity</p>
                <h2>Recent agreements</h2>
              </div>
              <Link href="/app/agreements" className="home-link">
                View all
              </Link>
            </div>
            {!recent.length ? (
              <div className="home-empty">
                <p>No agreements yet.</p>
              </div>
            ) : (
              <ul className="home-due">
                {recent.map((a) => (
                  <li key={a.id.toString()}>
                    <Link href={`/app/payments/${a.id.toString()}`}>
                      <span>
                        <strong>#{a.id.toString()}</strong>
                        <em>
                          {formatUnits(a.amount, TUSD8_DECIMALS)} tUSD8 · {statusLabel(a.status)}
                        </em>
                      </span>
                      <span>Open</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </aside>
      </section>
    </div>
  );
}
