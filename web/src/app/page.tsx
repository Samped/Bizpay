import Link from "next/link";
import { BrandOrbit } from "@/components/BrandOrbit";
import { NetworkProof } from "@/components/NetworkProof";
import { NetworkProofClient } from "@/components/NetworkProofClient";
import { getNetworkProofMetrics } from "@/lib/network-proof";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const metrics = await getNetworkProofMetrics().catch((err) => {
    console.error("[platform-metrics]", err);
    return null;
  });

  return (
    <main className="hero-bw">
      <div className="hero-grain" />
      <div className="landing-inner">
        <header className="landing-header animate-rise">
          <div className="landing-header-brand">
            <img
              src="/logo.png"
              alt=""
              width={48}
              height={48}
              className="landing-header-logo"
              draggable={false}
            />
            <span className="landing-header-word">Bizpay</span>
          </div>
          <div className="landing-header-links">
            <Link className="quiet landing-header-docs" href="/docs">
              Docs
            </Link>
            <Link className="quiet landing-header-signin" href="/connect">
              Sign in
            </Link>
            <Link className="btn-light landing-header-cta" href="/start">
              Get started
            </Link>
          </div>
        </header>

        <section className="landing-body">
          <div className="landing-copy">
            <h1 className="landing-headline animate-rise">
              Programmable business payouts on-chain.
            </h1>
            <p className="landing-lead animate-rise-late">
              Settle agreements, vendor payouts, payroll, and token distributions on QDay Aevum —
              humans authorize, contracts enforce.
            </p>
            <div className="landing-cta animate-rise-later">
              <Link className="btn-light btn-lg" href="/start">
                Get started
              </Link>
              <Link className="btn-invert btn-lg" href="/connect">
                Sign in
              </Link>
            </div>
          </div>

          <div className="animate-rise-later">
            <BrandOrbit />
          </div>
        </section>

        {metrics ? (
          <NetworkProof className="landing-net-proof animate-rise-later" href="/connect" metrics={metrics} />
        ) : (
          <NetworkProofClient className="landing-net-proof animate-rise-later" href="/connect" />
        )}

        <footer className="landing-footer">
          <span>Agreements</span>
          <span>Business payouts</span>
          <span>Payroll</span>
          <span className="tail">Token distribution</span>
        </footer>
      </div>
    </main>
  );
}
