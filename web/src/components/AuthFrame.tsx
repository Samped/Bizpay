import type { ReactNode } from "react";
import { BrandMark } from "./BrandMark";
import { BrandOrbit } from "./BrandOrbit";

export function AuthFrame({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="auth-frame">
      <section className="auth-visual hero-bw">
        <div className="hero-grain" />
        <div style={{ position: "relative", zIndex: 10 }}>
          <BrandMark tone="light" size={48} href="/" />
        </div>
        <div style={{ position: "relative", zIndex: 10, margin: "2.5rem auto", width: "100%", maxWidth: 380 }}>
          <BrandOrbit />
        </div>
        <div className="auth-visual-copy">
          <img
            src="/logo.png"
            alt="BizPay"
            width={120}
            height={120}
            className="auth-visual-logo"
            draggable={false}
          />
          <p>Programmable business payouts.</p>
        </div>
      </section>

      <section className="auth-form">
        <div className="auth-form-mobile-brand">
          <BrandMark tone="dark" size={48} href="/" />
        </div>
        <div className="auth-form-inner">
          <h1>{title}</h1>
          {lead ? <p className="auth-form-lead">{lead}</p> : null}
          <div className="auth-form-body">{children}</div>
        </div>
      </section>
    </main>
  );
}
