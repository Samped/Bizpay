"use client";

import { usePrivy } from "@privy-io/react-auth";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { fetchOrgProfile, type OrgProfile } from "@/lib/auth/workspace-client";
import { networks } from "@/lib/env";
import { isPrivyConfigured } from "@/lib/privy";
import { useNetwork } from "@/lib/network";
import { BrandMark } from "./BrandMark";

const navGroups = [
  {
    label: "Operations",
    links: [
      { href: "/app", label: "Overview" },
      { href: "/app/payouts", label: "Payouts" },
      { href: "/app/agreements", label: "Agreements" },
      { href: "/app/payroll", label: "Payroll" },
      { href: "/app/distribute", label: "Distribute" },
      { href: "/app/approvals", label: "Authorize" },
      { href: "/app/inbox", label: "Inbox" },
    ],
  },
  {
    label: "Finance",
    links: [
      { href: "/app/activity", label: "Activity" },
      { href: "/app/controls", label: "Controls" },
      { href: "/app/payees", label: "Payees" },
      { href: "/app/roles", label: "Roles" },
    ],
  },
  {
    label: "Workspace",
    links: [
      { href: "/app/docs", label: "Docs" },
      { href: "/app/export", label: "Export" },
      { href: "/app/settings", label: "Settings" },
    ],
  },
];

function AppShellAuthed({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { ready, authenticated, user, logout, getAccessToken } = usePrivy();
  const { net, select, switchingTo, switchError } = useNetwork();
  const [navOpen, setNavOpen] = useState(false);
  const [org, setOrg] = useState<OrgProfile | null>(null);
  const [allowed, setAllowed] = useState(false);
  const isOnboarding = pathname.startsWith("/app/onboarding");

  const email = user?.email?.address || "";

  useEffect(() => {
    if (!ready) return;
    if (!authenticated || !user) {
      setAllowed(false);
      router.replace("/connect");
      return;
    }
    let cancelled = false;
    (async () => {
      const profile = await fetchOrgProfile(user.id, getAccessToken);
      if (cancelled) return;
      setOrg(profile);
      if (!profile?.onboardingCompletedAt && !isOnboarding) {
        router.replace("/app/onboarding");
        return;
      }
      if (profile?.onboardingCompletedAt && isOnboarding) {
        router.replace("/app");
        return;
      }
      setAllowed(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, authenticated, user, router, isOnboarding, getAccessToken]);

  useEffect(() => {
    setNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!navOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNavOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [navOpen]);

  async function signOut() {
    await logout();
    router.push("/connect");
  }

  if (!ready || !allowed) {
    return (
      <div className="shell-loading">
        <BrandMark tone="dark" size={36} href={null} />
        <span className="shell-loading-text">Loading workspace…</span>
      </div>
    );
  }

  if (isOnboarding) {
    return <>{children}</>;
  }

  const nav = (
    <nav>
      {navGroups.map((group) => (
        <div key={group.label} className="shell-nav-group">
          <p className="shell-nav-label">{group.label}</p>
          {group.links.map((l) => {
            const active =
              pathname === l.href || (l.href !== "/app" && pathname.startsWith(l.href));
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`shell-nav-link${active ? " is-active" : ""}`}
                onClick={() => setNavOpen(false)}
              >
                {l.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className={`app-shell${navOpen ? " is-nav-open" : ""}`}>
      <header className="shell-top">
        <div className="shell-top-inner">
          <div className="shell-top-start">
            <button
              type="button"
              className="shell-menu-btn"
              aria-expanded={navOpen}
              aria-controls="shell-nav"
              aria-label={navOpen ? "Close menu" : "Open menu"}
              onClick={() => setNavOpen((v) => !v)}
            >
              <span className="shell-menu-icon" aria-hidden>
                <span />
                <span />
                <span />
              </span>
            </button>
            <BrandMark tone="dark" size={28} href="/app" className="shell-brand" />
            {org?.name ? <span className="shell-org">{org.name}</span> : null}
          </div>
          <div className="shell-top-end">
            {networks.length > 1 && (
              <div className="net-switch" role="radiogroup" aria-label="Network">
                {networks.map((n) => (
                  <button
                    key={n.key}
                    type="button"
                    role="radio"
                    aria-checked={n.key === net.key}
                    disabled={Boolean(switchingTo)}
                    title={`${n.chain.name} · chain ${n.chain.id}`}
                    onClick={() => select(n.key)}
                  >
                    <span className={`net-dot ${n.key}`} aria-hidden />
                    <span className="net-switch-label">{n.label}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="shell-connect">
              <ConnectButton
                showBalance={false}
                accountStatus={{ smallScreen: "avatar", largeScreen: "address" }}
                chainStatus={{ smallScreen: "none", largeScreen: "icon" }}
              />
            </div>
            {email ? <span className="shell-email" title={email}>{email}</span> : null}
            <button
              type="button"
              className="btn-quiet btn-sm shell-signout"
              aria-label="Sign out"
              onClick={() => void signOut()}
            >
              <span className="shell-signout-full">Sign out</span>
              <span className="shell-signout-short" aria-hidden>
                Out
              </span>
            </button>
          </div>
        </div>
      </header>

      {switchingTo && (
        <div className="banner info" role="status">
          <div className="banner-inner">
            <span>
              Confirm the switch to <strong>{switchingTo.chain.name}</strong> in your wallet.
            </span>
          </div>
        </div>
      )}
      {switchError && !switchingTo && (
        <div className="banner" role="alert">
          <div className="banner-inner">
            <span>{switchError}</span>
          </div>
        </div>
      )}

      <button
        type="button"
        className="shell-nav-backdrop"
        aria-label="Close menu"
        hidden={!navOpen}
        onClick={() => setNavOpen(false)}
      />

      <div className="shell-body">
        <aside id="shell-nav" className={`shell-nav${navOpen ? " is-open" : ""}`} aria-label="Operations">
          <div className="shell-nav-mobile-head">
            <p className="shell-nav-mobile-title">{org?.name || "Bizpay"}</p>
            <button type="button" className="shell-nav-close" onClick={() => setNavOpen(false)}>
              Close
            </button>
          </div>
          {nav}
        </aside>
        <main className="shell-main">{children}</main>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  if (!isPrivyConfigured()) {
    return (
      <div className="shell-loading">
        <BrandMark tone="dark" size={36} href={null} />
        <span>Set NEXT_PUBLIC_PRIVY_APP_ID to continue.</span>
      </div>
    );
  }
  return <AppShellAuthed>{children}</AppShellAuthed>;
}
