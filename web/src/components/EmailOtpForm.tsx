"use client";

import { useLoginWithEmail, usePrivy } from "@privy-io/react-auth";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { fetchOrgProfile } from "@/lib/auth/workspace-client";
import { isPrivyConfigured } from "@/lib/privy";

const CODE_LEN = 6;

function PrivyEmailOtpForm({
  intent = "signin",
  submitLabel = "Continue",
  onStepChange,
}: {
  intent?: "signin" | "start";
  submitLabel?: string;
  onStepChange?: (step: "email" | "code", email: string) => void;
}) {
  const router = useRouter();
  const { ready, authenticated, user, getAccessToken } = usePrivy();
  const { sendCode, loginWithCode, state } = useLoginWithEmail();
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState<string[]>(() => Array(CODE_LEN).fill(""));
  const [step, setStep] = useState<"email" | "code">("email");
  const [error, setError] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const codeGroupId = useId();

  useEffect(() => {
    if (!ready || !authenticated || !user) return;
    let cancelled = false;
    (async () => {
      const profile = await fetchOrgProfile(user.id, getAccessToken);
      if (cancelled) return;
      router.replace(profile?.onboardingCompletedAt ? "/app" : "/app/onboarding");
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, authenticated, user, router, getAccessToken]);

  useEffect(() => {
    onStepChange?.(step, email.trim().toLowerCase());
  }, [step, onStepChange]); // eslint-disable-line react-hooks/exhaustive-deps -- only notify on step change

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (step !== "code") return;
    const id = window.setTimeout(() => inputRefs.current[0]?.focus(), 40);
    return () => window.clearTimeout(id);
  }, [step]);

  const code = digits.join("");
  const sending = state.status === "sending-code" || state.status === "submitting-code";
  const busy = !ready || sending;
  const normalizedEmail = email.trim().toLowerCase();
  const verifyingRef = useRef(false);

  async function requestOtp(e?: FormEvent) {
    e?.preventDefault();
    if (!ready) {
      setError("Sign-in is still starting — try again in a moment.");
      return;
    }
    if (!normalizedEmail) return;
    setError("");
    try {
      await sendCode({ email: normalizedEmail });
      setDigits(Array(CODE_LEN).fill(""));
      setStep("code");
      setResendIn(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send code");
    }
  }

  async function verifyOtp(e?: FormEvent) {
    e?.preventDefault();
    if (!ready || verifyingRef.current) {
      if (!ready) setError("Sign-in is still starting — try again in a moment.");
      return;
    }
    const value = digits.join("");
    if (value.length < CODE_LEN) return;
    verifyingRef.current = true;
    setError("");
    try {
      await loginWithCode({ code: value });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid code");
      setDigits(Array(CODE_LEN).fill(""));
      inputRefs.current[0]?.focus();
    } finally {
      verifyingRef.current = false;
    }
  }

  useEffect(() => {
    if (step !== "code") return;
    if (code.length !== CODE_LEN) return;
    if (busy || verifyingRef.current) return;
    void verifyOtp();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- auto-submit when digits complete
  }, [code, step]);

  function setDigitAt(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }

    const chars = cleaned.slice(0, CODE_LEN - index).split("");
    setDigits((prev) => {
      const next = [...prev];
      chars.forEach((ch, i) => {
        next[index + i] = ch;
      });
      return next;
    });
    const focusTo = Math.min(index + chars.length, CODE_LEN - 1);
    inputRefs.current[focusTo]?.focus();
  }

  function onDigitKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      e.preventDefault();
      setDigits((prev) => {
        const next = [...prev];
        next[index - 1] = "";
        return next;
      });
      inputRefs.current[index - 1]?.focus();
    }
    if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    }
    if (e.key === "ArrowRight" && index < CODE_LEN - 1) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  }

  function onDigitPaste(e: ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, CODE_LEN);
    if (!pasted) return;
    e.preventDefault();
    const next = Array(CODE_LEN)
      .fill("")
      .map((_, i) => pasted[i] || "");
    setDigits(next);
    inputRefs.current[Math.min(pasted.length, CODE_LEN) - 1]?.focus();
  }

  function backToEmail() {
    setStep("email");
    setDigits(Array(CODE_LEN).fill(""));
    setError("");
    setResendIn(0);
  }

  if (ready && authenticated) {
    return <p className="auth-hint" style={{ marginTop: 0 }}>Signed in — redirecting…</p>;
  }

  if (step === "code") {
    return (
      <div className="auth-otp stack" style={{ gap: 18 }}>
        <p className="auth-otp-lead">
          We sent a {CODE_LEN}-digit code to <strong>{normalizedEmail}</strong>
        </p>

        <form onSubmit={verifyOtp} className="stack" style={{ gap: 16 }}>
          <div
            className="auth-otp-digits"
            role="group"
            aria-labelledby={codeGroupId}
            onPaste={onDigitPaste}
          >
            <span id={codeGroupId} className="sr-only">
              One-time code
            </span>
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(el) => {
                  inputRefs.current[index] = el;
                }}
                className="auth-otp-digit"
                inputMode="numeric"
                autoComplete={index === 0 ? "one-time-code" : "off"}
                aria-label={`Digit ${index + 1}`}
                maxLength={1}
                value={digit}
                disabled={busy}
                onChange={(e) => setDigitAt(index, e.target.value)}
                onKeyDown={(e) => onDigitKeyDown(index, e)}
                onFocus={(e) => e.currentTarget.select()}
              />
            ))}
          </div>

          <button
            type="submit"
            className="btn-dark w-full btn-lg"
            disabled={busy || code.length < CODE_LEN}
          >
            {state.status === "submitting-code" ? "Verifying…" : submitLabel}
          </button>
        </form>

        <div className="auth-otp-actions">
          <button
            type="button"
            className="auth-otp-link"
            disabled={busy || resendIn > 0}
            onClick={() => void requestOtp()}
          >
            {state.status === "sending-code"
              ? "Sending…"
              : resendIn > 0
                ? `Resend in ${resendIn}s`
                : "Resend code"}
          </button>
          <button type="button" className="auth-otp-link" disabled={busy} onClick={backToEmail}>
            Use a different email
          </button>
        </div>

        {error ? <div className="callout bad">{error}</div> : null}
        <p className="auth-hint auth-otp-intent">
          {intent === "start" ? "Creating your Bizpay workspace." : "Signing in to Bizpay."}
        </p>
      </div>
    );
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
            disabled={busy}
          />
        </label>
        <button type="submit" className="btn-dark w-full btn-lg" disabled={busy || !normalizedEmail}>
          {state.status === "sending-code" ? "Sending…" : !ready ? "Preparing…" : "Send code"}
        </button>
      </form>

      {error ? <div className="callout bad">{error}</div> : null}
    </div>
  );
}

export function EmailOtpForm(props: {
  intent?: "signin" | "start";
  submitLabel?: string;
  onStepChange?: (step: "email" | "code", email: string) => void;
}) {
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
