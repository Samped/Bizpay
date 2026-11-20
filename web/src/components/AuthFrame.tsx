import type { ReactNode } from "react";
import { BrandMark } from "./BrandMark";
import { BrandOrbit } from "./BrandOrbit";

export function AuthFrame({
  title,
  children,
}: {
  title: string;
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
            width={160}
            height={160}
            className="landing-logo-img"
            style={{ width: 160, height: 160, marginBottom: 12 }}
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
          <div className="auth-form-body">{children}</div>
        </div>
      </section>
    </main>
  );
}
