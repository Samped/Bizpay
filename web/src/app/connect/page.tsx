"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { AuthFrame } from "@/components/AuthFrame";
import { EmailOtpForm } from "@/components/EmailOtpForm";

export default function ConnectPage() {
  const [step, setStep] = useState<"email" | "code">("email");

  const onStepChange = useCallback((next: "email" | "code") => {
    setStep(next);
  }, []);

  return (
    <AuthFrame title={step === "code" ? "Enter code" : "Sign in"}>
      <EmailOtpForm intent="signin" submitLabel="Sign in" onStepChange={onStepChange} />
      {step === "email" ? (
        <p className="auth-hint" style={{ marginTop: 16 }}>
          New here?{" "}
          <Link href="/start" style={{ color: "var(--ink)" }}>
            Get started
          </Link>
        </p>
      ) : null}
    </AuthFrame>
  );
}
