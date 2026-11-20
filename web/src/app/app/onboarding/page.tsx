"use client";

import { usePrivy } from "@privy-io/react-auth";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { AuthFrame } from "@/components/AuthFrame";
import { BUSINESS_TYPES, COUNTRY_OPTIONS, type BusinessType } from "@/lib/auth/constants";
import { readOrgProfile, saveOrgProfile } from "@/lib/auth/workspace-client";
import { isPrivyConfigured } from "@/lib/privy";

function normalizeHttpUrl(raw?: string | null) {
  const v = (raw || "").trim();
  if (!v) return null;
  const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withProto);
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

function OnboardingForm() {
  const router = useRouter();
  const { ready, authenticated, user } = usePrivy();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [businessType, setBusinessType] = useState<BusinessType>("startup");
  const [country, setCountry] = useState("");
  const [industry, setIndustry] = useState("");
  const [website, setWebsite] = useState("");
  const [socialUrl, setSocialUrl] = useState("");

  const email = user?.email?.address || "";

  useEffect(() => {
    if (!ready) return;
    if (!authenticated || !user) {
      router.replace("/start");
      return;
    }
    const existing = readOrgProfile(user.id);
    if (existing?.onboardingCompletedAt) {
      router.replace("/app");
    }
  }, [ready, authenticated, user, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError("");
    try {
      const trimmed = name.trim();
      if (trimmed.length < 2) throw new Error("Company name is required");
      if (!country) throw new Error("Select the country where the company is registered.");

      saveOrgProfile(user.id, {
        name: trimmed,
        legalName: legalName.trim() || null,
        businessType,
        industry: industry.trim() || null,
        country: country.toUpperCase().slice(0, 2),
        website: normalizeHttpUrl(website),
        socialUrl: normalizeHttpUrl(socialUrl),
        onboardingCompletedAt: new Date().toISOString(),
      });
      router.replace("/app");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
      setBusy(false);
    }
  }

  if (!ready || !authenticated) {
    return (
      <AuthFrame title="Company profile">
        <p className="auth-hint" style={{ marginTop: 0 }}>
          Loading…
        </p>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame title="Company profile">
      <form className="stack" style={{ gap: 14 }} onSubmit={onSubmit}>
        {error ? <div className="callout bad">{error}</div> : null}

        <label className="field">
          Company / brand name
          <input
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Acme Labs"
            autoFocus
          />
        </label>

        <label className="field">
          Legal name
          <input
            value={legalName}
            onChange={(e) => setLegalName(e.target.value)}
            placeholder="Acme Labs Ltd"
          />
        </label>

        <div className="form-grid two">
          <label className="field">
            Business type
            <select
              required
              value={businessType}
              onChange={(e) => setBusinessType(e.target.value as BusinessType)}
              className="input"
            >
              {BUSINESS_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Business location
            <select
              required
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="input"
            >
              <option value="" disabled>
                Select country
              </option>
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          Industry
          <input
            value={industry}
            onChange={(e) => setIndustry(e.target.value)}
            placeholder="Fintech, logistics, SaaS…"
          />
        </label>

        <label className="field">
          Website
          <input
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="https://acme.example"
          />
        </label>

        <label className="field">
          Social profile
          <input
            value={socialUrl}
            onChange={(e) => setSocialUrl(e.target.value)}
            placeholder="https://linkedin.com/company/…"
          />
        </label>

        <button type="submit" className="btn-dark w-full btn-lg" disabled={busy}>
          {busy ? "Saving…" : "Continue"}
        </button>
        {email ? <p className="auth-hint">Signed in as {email}</p> : null}
      </form>
    </AuthFrame>
  );
}

export default function OnboardingPage() {
  if (!isPrivyConfigured()) {
    return (
      <AuthFrame title="Company profile">
        <div className="callout warn">Set NEXT_PUBLIC_PRIVY_APP_ID to continue.</div>
      </AuthFrame>
    );
  }
  return <OnboardingForm />;
}
