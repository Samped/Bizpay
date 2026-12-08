import Link from "next/link";
import type { NetworkProofMetrics } from "@/lib/network-proof";

type Props = {
  metrics: NetworkProofMetrics;
  href?: string;
  className?: string;
};

export function NetworkProof({ metrics, href = "/app/activity", className }: Props) {
  const stats = [
    {
      value: metrics.entities.toLocaleString(),
      label: "Businesses & Entities",
    },
    {
      value: metrics.agreements.toLocaleString(),
      label: "Escrow agreements",
      note: `${metrics.payouts.toLocaleString()} vault payouts`,
    },
    {
      value: metrics.payroll.toLocaleString(),
      label: "Payroll runs",
      note: `${metrics.campaigns.toLocaleString()} distribution campaigns`,
    },
    {
      value: (
        metrics.agreements +
        metrics.payouts +
        metrics.payroll +
        metrics.campaigns
      ).toLocaleString(),
      label: "On-chain actions",
      note: "across Bizpay rails",
    },
  ];

  return (
    <section className={["net-proof", className].filter(Boolean).join(" ")} aria-label="Network">
      <Link href={href} className="net-proof-kicker">
        Live network
      </Link>
      <dl>
        {stats.map((item) => (
          <div key={item.label}>
            <dd>{item.value}</dd>
            <dt>{item.label}</dt>
            {item.note ? <p>{item.note}</p> : null}
          </div>
        ))}
      </dl>
    </section>
  );
}
