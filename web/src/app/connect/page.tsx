"use client";

import Link from "next/link";
import { AuthFrame } from "@/components/AuthFrame";
import { EmailOtpForm } from "@/components/EmailOtpForm";

export default function ConnectPage() {
  return (
    <AuthFrame title="Sign in">
      <EmailOtpForm intent="signin" submitLabel="Sign in" />
      <p className="auth-hint" style={{ marginTop: 16 }}>
        New here?{" "}
        <Link href="/start" style={{ color: "var(--ink)" }}>
          Get started
        </Link>
      </p>
    </AuthFrame>
  );
}
