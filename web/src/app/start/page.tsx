"use client";

import Link from "next/link";
import { AuthFrame } from "@/components/AuthFrame";
import { EmailOtpForm } from "@/components/EmailOtpForm";

export default function StartPage() {
  return (
    <AuthFrame title="Get started">
      <EmailOtpForm intent="start" submitLabel="Continue" />
      <p className="auth-hint" style={{ marginTop: 16 }}>
        Already have an account?{" "}
        <Link href="/connect" style={{ color: "var(--ink)" }}>
          Sign in
        </Link>
      </p>
    </AuthFrame>
  );
}
