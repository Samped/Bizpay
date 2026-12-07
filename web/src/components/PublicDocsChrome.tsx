import Link from "next/link";
import type { ReactNode } from "react";

export function PublicDocsChrome({ children }: { children: ReactNode }) {
  return (
    <div className="public-docs">
      <header className="public-docs-top">
        <div className="public-docs-top-inner">
          <Link href="/" className="landing-header-brand public-docs-brand">
            <img
              src="/logo.png"
              alt=""
              width={36}
              height={36}
              className="landing-header-logo"
              draggable={false}
            />
            <span className="landing-header-word public-docs-word">Bizpay</span>
          </Link>
          <div className="landing-header-links">
            <Link className="quiet public-docs-quiet landing-header-docs" href="/docs">
              Docs
            </Link>
            <Link className="quiet public-docs-quiet landing-header-signin" href="/connect">
              Sign in
            </Link>
            <Link className="btn-dark btn-sm landing-header-cta" href="/start">
              Get started
            </Link>
          </div>
        </div>
      </header>
      <main className="public-docs-main">{children}</main>
    </div>
  );
}
