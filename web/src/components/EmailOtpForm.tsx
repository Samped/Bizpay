"use client";

import { useLoginWithEmail, usePrivy } from "@privy-io/react-auth";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { readOrgProfile } from "@/lib/auth/workspace-client";
import { isPrivyConfigured } from "@/lib/privy";

function PrivyEmailOtpForm({
  intent = "signin",
  submitLabel = "Continue",
}: {
  intent?: "signin" | "start";
  submitLabel?: string;
}) {
  const router = useRouter();
  const { ready, authenticated, user } = usePrivy();
  const { sendCode, loginWithCode, state } = useLoginWithEmail();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!ready || !authenticated || !user) return;
    const profile = readOrgProfile(user.id);
    router.replace(profile?.onboardingCompletedAt ? "/app" : "/app/onboarding");
  }, [ready, authenticated, user, router]);

  async function requestOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) {
      setError("Sign-in is still starting — try again in a moment.");
      return;
    }
    setError("");
    setStatus("Sending code…");
    try {
      await sendCode({ email: email.trim().toLowerCase() });
      setSent(true);
      setStatus(`Code sent to ${email.trim().toLowerCase()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send code");
      setStatus("");
    }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) {
      setError("Sign-in is still starting — try again in a moment.");
      return;
    }
    setError("");
    setStatus("Verifying…");
    try {
      await loginWithCode({ code: code.trim() });
      setStatus("Signed in");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid code");
      setStatus("");
    }
  }

  const sending = state.status === "sending-code" || state.status === "submitting-code";
  const busy = !ready || sending;

  // Keep the form mounted immediately; only redirect chrome once Privy confirms a session.
  if (ready && authenticated) {
    return <p className="auth-hint" style={{ marginTop: 0 }}>Signed in — redirecting…</p>;
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <form onSubmit={requestOtp} className="stack" style={{ gap: 14 }}>
        <label className="field">
          Work email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            autoFocus
          />
        </label>
        <button type="submit" className="btn-dark w-full btn-lg" disabled={busy || !email.trim()}>
          {state.status === "sending-code" ? "Sending…" : !ready ? "Preparing…" : "Send code"}
        </button>
      </form>

      {sent ? (
        <form onSubmit={verifyOtp} className="stack" style={{ gap: 14 }}>
          <label className="field">
            One-time code
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="6-digit code"
              autoFocus
            />
          </label>
          <button
            type="submit"
            className="btn-dark w-full btn-lg"
            disabled={busy || code.length < 6}
          >
            {state.status === "submitting-code" ? "Verifying…" : submitLabel}
          </button>
        </form>
      ) : null}

      {status ? <p className="auth-hint">{status}</p> : null}
      {error ? <div className="callout bad">{error}</div> : null}
    </div>
  );
}

export function EmailOtpForm(props: { intent?: "signin" | "start"; submitLabel?: string }) {
  if (!isPrivyConfigured()) {
    return (
      <div className="callout warn">
        Set <code>NEXT_PUBLIC_PRIVY_APP_ID</code> in <code>web/.env.local</code> from{" "}
        <a href="https://dashboard.privy.io" target="_blank" rel="noreferrer">
          dashboard.privy.io
        </a>
        , enable <strong>Email</strong> login, then restart the app.
      </div>
    );
  }
  return <PrivyEmailOtpForm {...props} />;
}
