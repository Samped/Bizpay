const stages = [
  { key: "propose", label: "Propose" },
  { key: "controls", label: "Controls" },
  { key: "authorize", label: "Authorize" },
  { key: "settle", label: "Settle" },
] as const;

const rows = [
  { id: "AGR-2841", amount: "12,400.00", status: "Authorized", tone: "live" },
  { id: "PAY-2840", amount: "3,150.00", status: "In vault", tone: "mid" },
  { id: "PRL-2839", amount: "8,020.00", status: "Payroll", tone: "idle" },
] as const;

/** Sleek settlement rail — replaces the orbit animation on landing/auth. */
export function BrandOrbit({ className = "" }: { className?: string }) {
  return (
    <div className={`hero-flow ${className}`} aria-hidden>
      <div className="hero-flow-card">
        <div className="hero-flow-top">
          <span className="hero-flow-kicker">Settlement rail</span>
          <span className="hero-flow-live">
            <span className="hero-flow-live-dot" />
            Live
          </span>
        </div>

        <div className="hero-flow-rail">
          <div className="hero-flow-track">
            <div className="hero-flow-progress" />
            <div className="hero-flow-cursor" />
          </div>
          <div className="hero-flow-stages">
            {stages.map((s) => (
              <div key={s.key} className="hero-flow-stage">
                <span className="hero-flow-node" />
                <span className="hero-flow-stage-label">{s.label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="hero-flow-ledger">
          <div className="hero-flow-ledger-head">
            <span>Payment</span>
            <span>Amount</span>
            <span>Status</span>
          </div>
          {rows.map((row, i) => (
            <div
              key={row.id}
              className={`hero-flow-row tone-${row.tone}`}
              style={{ ["--i" as string]: i }}
            >
              <span className="mono">{row.id}</span>
              <span className="num">{row.amount}</span>
              <span className="hero-flow-status">{row.status}</span>
            </div>
          ))}
        </div>

        <div className="hero-flow-scan" />
      </div>
    </div>
  );
}
