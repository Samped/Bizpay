"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useMemo, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { addressUrl, TUSD8_ADDRESS } from "@aevum-kit/aevum";
import { DashHeader, DashPage } from "@/components/dash";
import { fetchOrgProfile, persistOrgProfile, readOrgProfile } from "@/lib/auth/workspace-client";
import { useNetwork } from "@/lib/network";

type Tab = "workspace" | "developers" | "integrations";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "workspace", label: "Workspace" },
  { id: "integrations", label: "Integrations" },
  { id: "developers", label: "Developers" },
];

type Connector = {
  id: string;
  provider: "odoo" | "erpnext" | "webhook" | "custom";
  name: string;
  baseUrl: string;
  status: "connected" | "draft" | "error";
  createdAt: string;
};

type ApiKeyRow = {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  secretOnce?: string;
};

const CONNECTORS_KEY = "bizpay:connectors";
const API_KEYS_KEY = "bizpay:api-keys";

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function SettingsInner() {
  const params = useSearchParams();
  const { user, getAccessToken } = usePrivy();
  const { net } = useNetwork();
  const initialTab = (params.get("tab") as Tab) || "workspace";
  const [tab, setTab] = useState<Tab>(TABS.some((t) => t.id === initialTab) ? initialTab : "workspace");

  const [orgName, setOrgName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [website, setWebsite] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  const [saveError, setSaveError] = useState("");

  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [provider, setProvider] = useState<Connector["provider"]>("odoo");
  const [connName, setConnName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");

  const [apiKeys, setApiKeys] = useState<ApiKeyRow[]>([]);
  const [keyName, setKeyName] = useState("Partner API");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webhookSaved, setWebhookSaved] = useState("");

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      const org = (await fetchOrgProfile(user.id, getAccessToken)) || readOrgProfile(user.id);
      if (cancelled) return;
      if (org) {
        setOrgName(org.name || "");
        setLegalName(org.legalName || "");
        setWebsite(org.website || "");
      }
      setConnectors(loadJson(CONNECTORS_KEY, []));
      setApiKeys(loadJson(API_KEYS_KEY, []));
      setWebhookUrl(localStorage.getItem("bizpay:webhook-url") || "");
    })();
    return () => {
      cancelled = true;
    };
  }, [user, getAccessToken]);

  useEffect(() => {
    const t = params.get("tab") as Tab | null;
    if (t && TABS.some((x) => x.id === t)) setTab(t);
  }, [params]);

  const contractRows = useMemo(
    () => [
      { label: "BizpayEscrow", value: net.escrow || "—" },
      { label: "PayeeRegistry", value: net.registry || "—" },
      { label: "tUSD8", value: TUSD8_ADDRESS },
      { label: "Chain ID", value: String(net.chain.id) },
      { label: "Deploy block", value: net.deployBlock?.toString() || "—" },
    ],
    [net],
  );

  async function saveWorkspace(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setSaveError("");
    try {
      const existing = (await fetchOrgProfile(user.id, getAccessToken)) || readOrgProfile(user.id);
      await persistOrgProfile(
        user.id,
        {
          name: orgName.trim() || existing?.name || "Workspace",
          legalName: legalName.trim() || null,
          businessType: existing?.businessType || "startup",
          industry: existing?.industry || null,
          country: existing?.country || "US",
          website: website.trim() || null,
          socialUrl: existing?.socialUrl || null,
          onboardingCompletedAt: existing?.onboardingCompletedAt || new Date().toISOString(),
        },
        getAccessToken,
      );
      setSavedMsg("Workspace saved");
      setTimeout(() => setSavedMsg(""), 2000);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save");
    }
  }

  function addConnector(e: FormEvent) {
    e.preventDefault();
    const row: Connector = {
      id: crypto.randomUUID(),
      provider,
      name: connName.trim() || provider,
      baseUrl: baseUrl.trim(),
      status: baseUrl.trim() ? "connected" : "draft",
      createdAt: new Date().toISOString(),
    };
    const next = [row, ...connectors];
    setConnectors(next);
    localStorage.setItem(CONNECTORS_KEY, JSON.stringify(next));
    setConnName("");
    setBaseUrl("");
  }

  function removeConnector(id: string) {
    const next = connectors.filter((c) => c.id !== id);
    setConnectors(next);
    localStorage.setItem(CONNECTORS_KEY, JSON.stringify(next));
  }

  function createApiKey(e: FormEvent) {
    e.preventDefault();
    const secret = `bp_live_${crypto.randomUUID().replace(/-/g, "")}`;
    const row: ApiKeyRow = {
      id: crypto.randomUUID(),
      name: keyName.trim() || "API key",
      prefix: `${secret.slice(0, 12)}…`,
      createdAt: new Date().toISOString(),
      secretOnce: secret,
    };
    const persisted = apiKeys.map(({ id, name, prefix, createdAt }) => ({
      id,
      name,
      prefix,
      createdAt,
    }));
    setApiKeys([row, ...persisted]);
    localStorage.setItem(API_KEYS_KEY, JSON.stringify([{ id: row.id, name: row.name, prefix: row.prefix, createdAt: row.createdAt }, ...persisted]));
  }

  function revokeKey(id: string) {
    const next = apiKeys
      .filter((k) => k.id !== id)
      .map(({ id: kid, name, prefix, createdAt }) => ({ id: kid, name, prefix, createdAt }));
    setApiKeys(next);
    localStorage.setItem(API_KEYS_KEY, JSON.stringify(next));
  }

  function saveWebhook(e: FormEvent) {
    e.preventDefault();
    localStorage.setItem("bizpay:webhook-url", webhookUrl.trim());
    setWebhookSaved("Webhook endpoint saved for this browser workspace");
    setTimeout(() => setWebhookSaved(""), 2500);
  }

  return (
    <DashPage>
      <DashHeader
        eyebrow="Workspace"
        title="Settings"
        lead="Configure company profile, ERP connectors, and Partner API access for finance systems."
      />

      <div className="settings-tabs" role="tablist" aria-label="Settings sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`settings-tab${tab === t.id ? " is-active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "workspace" ? (
        <section className="home-card" style={{ padding: "1.2rem" }}>
          <p className="home-kicker">Company</p>
          <h2 style={{ margin: "0.2rem 0 1rem", fontFamily: "var(--font-display)", fontSize: "1.1rem" }}>
            Workspace profile
          </h2>
          <form className="stack" style={{ gap: 14, maxWidth: 520 }} onSubmit={saveWorkspace}>
            <label className="field">
              Brand name
              <input value={orgName} onChange={(e) => setOrgName(e.target.value)} required minLength={2} />
            </label>
            <label className="field">
              Legal name
              <input value={legalName} onChange={(e) => setLegalName(e.target.value)} />
            </label>
            <label className="field">
              Website
              <input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" />
            </label>
            <button type="submit" className="btn-dark" style={{ width: "fit-content" }}>
              Save workspace
            </button>
            {savedMsg ? <p className="auth-hint">{savedMsg}</p> : null}
            {saveError ? <div className="callout bad">{saveError}</div> : null}
          </form>
        </section>
      ) : null}

      {tab === "integrations" ? (
        <div className="home-board" style={{ display: "grid", gap: "1rem" }}>
          <section className="home-card" style={{ padding: "1.2rem" }}>
            <p className="home-kicker">ERP</p>
            <h2 style={{ margin: "0.2rem 0 0.75rem", fontFamily: "var(--font-display)", fontSize: "1.1rem" }}>
              Connect AP systems
            </h2>
            <p className="home-lead" style={{ marginBottom: "1rem" }}>
              Register Odoo, ERPNext, or a custom AP endpoint. Credentials stay in this browser until a
              server connector is enabled — ready for enterprise rollout.
            </p>
            <form className="stack" style={{ gap: 12, maxWidth: 520 }} onSubmit={addConnector}>
              <label className="field">
                Provider
                <select value={provider} onChange={(e) => setProvider(e.target.value as Connector["provider"])}>
                  <option value="odoo">Odoo</option>
                  <option value="erpnext">ERPNext / Frappe</option>
                  <option value="webhook">Outbound webhook</option>
                  <option value="custom">Custom REST</option>
                </select>
              </label>
              <label className="field">
                Display name
                <input value={connName} onChange={(e) => setConnName(e.target.value)} placeholder="Finance Odoo" />
              </label>
              <label className="field">
                Base URL
                <input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://erp.company.com"
                  required
                />
              </label>
              <button type="submit" className="btn-dark" style={{ width: "fit-content" }}>
                Save connector
              </button>
            </form>
          </section>

          <section className="home-card" style={{ padding: "1.2rem" }}>
            <p className="home-kicker">Active</p>
            <h2 style={{ margin: "0.2rem 0 0.75rem", fontFamily: "var(--font-display)", fontSize: "1.1rem" }}>
              Connectors
            </h2>
            {!connectors.length ? (
              <p className="home-muted">No connectors yet.</p>
            ) : (
              <ul className="home-due" style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {connectors.map((c) => (
                  <li
                    key={c.id}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 12,
                      padding: "0.75rem 0",
                      borderBottom: "1px solid var(--line)",
                    }}
                  >
                    <div>
                      <strong>
                        {c.name} · {c.provider}
                      </strong>
                      <div className="meta">{c.baseUrl}</div>
                      <span className={`chip ${c.status === "connected" ? "good" : "warn"}`}>{c.status}</span>
                    </div>
                    <button type="button" className="btn-quiet btn-sm" onClick={() => removeConnector(c.id)}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="home-card" style={{ padding: "1.2rem" }}>
            <p className="home-kicker">On-chain</p>
            <h2 style={{ margin: "0.2rem 0 0.75rem", fontFamily: "var(--font-display)", fontSize: "1.1rem" }}>
              Settlement contracts
            </h2>
            <div className="home-table-wrap">
              <table className="home-table">
                <tbody>
                  {contractRows.map((r) => (
                    <tr key={r.label}>
                      <td>{r.label}</td>
                      <td className="num">
                        {r.value.startsWith("0x") ? (
                          <a href={addressUrl(r.value)} target="_blank" rel="noreferrer">
                            {r.value}
                          </a>
                        ) : (
                          r.value
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      {tab === "developers" ? (
        <div className="stack" style={{ gap: "1rem" }}>
          <section className="home-card" style={{ padding: "1.2rem" }}>
            <p className="home-kicker">Partner API</p>
            <h2 style={{ margin: "0.2rem 0 0.75rem", fontFamily: "var(--font-display)", fontSize: "1.1rem" }}>
              API keys
            </h2>
            <p className="home-lead" style={{ marginBottom: "1rem" }}>
              Issue keys for invoice ingest and payment intents. Secrets are shown once; store them in your
              vault.
            </p>
            <form className="stack" style={{ gap: 12, maxWidth: 420 }} onSubmit={createApiKey}>
              <label className="field">
                Key name
                <input value={keyName} onChange={(e) => setKeyName(e.target.value)} />
              </label>
              <button type="submit" className="btn-dark" style={{ width: "fit-content" }}>
                Create key
              </button>
            </form>
            <div className="list" style={{ marginTop: 16 }}>
              {apiKeys.map((k) => (
                <div className="list-item" key={k.id}>
                  <div className="stack">
                    <strong>{k.name}</strong>
                    <span className="meta">
                      {k.prefix} · {new Date(k.createdAt).toLocaleString()}
                    </span>
                    {k.secretOnce ? (
                      <code style={{ fontSize: 12, wordBreak: "break-all" }}>{k.secretOnce}</code>
                    ) : null}
                  </div>
                  <button type="button" className="btn-quiet btn-sm" onClick={() => revokeKey(k.id)}>
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="home-card" style={{ padding: "1.2rem" }}>
            <p className="home-kicker">Events</p>
            <h2 style={{ margin: "0.2rem 0 0.75rem", fontFamily: "var(--font-display)", fontSize: "1.1rem" }}>
              Webhooks
            </h2>
            <form className="stack" style={{ gap: 12, maxWidth: 520 }} onSubmit={saveWebhook}>
              <label className="field">
                Endpoint URL
                <input
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://hooks.company.com/bizpay"
                />
              </label>
              <p className="auth-hint">
                Suggested events: <code>agreement.created</code>, <code>escrow.funded</code>,{" "}
                <code>payment.released</code>
              </p>
              <button type="submit" className="btn-dark" style={{ width: "fit-content" }}>
                Save webhook
              </button>
              {webhookSaved ? <p className="auth-hint">{webhookSaved}</p> : null}
            </form>
          </section>

          <p className="auth-hint">
            Prefer the console flows?{" "}
            <Link href="/app" style={{ color: "var(--ink)" }}>
              Back to overview
            </Link>
          </p>
        </div>
      ) : null}
    </DashPage>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="auth-hint">Loading settings…</p>}>
      <SettingsInner />
    </Suspense>
  );
}
