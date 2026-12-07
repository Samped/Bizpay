"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { AuthFrame } from "@/components/AuthFrame";
import { EmailOtpForm } from "@/components/EmailOtpForm";

export default function StartPage() {
  const [step, setStep] = useState<"email" | "code">("email");

  const onStepChange = useCallback((next: "email" | "code") => {
    setStep(next);
  }, []);

  return (
    <AuthFrame title={step === "code" ? "Enter code" : "Get started"}>
      <EmailOtpForm intent="start" submitLabel="Continue" onStepChange={onStepChange} />
      {step === "email" ? (
        <p className="auth-hint" style={{ marginTop: 16 }}>
          Already have an account?{" "}
          <Link href="/connect" style={{ color: "var(--ink)" }}>
            Sign in
          </Link>
        </p>
      ) : null}
    </AuthFrame>
  );
}
