"use client";

import Link from "next/link";
import { DashHeader, DashPage } from "@/components/dash";
import { DOC_ENTRIES } from "@/lib/docs-catalog";

export default function DocsIndexPage() {
  return (
    <DashPage className="docs-shell">
      <DashHeader
        eyebrow="Documentation"
        title="Enterprise docs"
        lead="Product model, architecture, contracts, operator rails, security, operations, and integrations — in the console."
      />

      <div className="docs-principle">
        <p className="docs-principle-kicker">North star</p>
        <p className="docs-principle-text">Humans authorize. Contracts enforce. AI never moves funds.</p>
      </div>

      <div className="docs-card-grid">
        {DOC_ENTRIES.map((doc, index) => (
          <Link key={doc.slug} href={`/app/docs/${doc.slug}`} className="docs-card">
            <span className="docs-card-index">{String(index + 1).padStart(2, "0")}</span>
            <p className="docs-card-eyebrow">{doc.eyebrow}</p>
            <h2>{doc.title}</h2>
            <p className="docs-card-summary">{doc.summary}</p>
            <p className="docs-card-audience">{doc.audience}</p>
            <span className="docs-card-cta">Open</span>
          </Link>
        ))}
      </div>
    </DashPage>
  );
}
