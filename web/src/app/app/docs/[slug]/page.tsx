"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { DashHeader, DashPage, DashPanel } from "@/components/dash";
import { DocsMarkdown } from "@/components/DocsMarkdown";
import { DOC_ENTRIES, getDoc, isDocSlug } from "@/lib/docs-catalog";

export default function DocArticlePage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  if (!isDocSlug(slug)) {
    return (
      <DashPage>
        <DashHeader eyebrow="Docs" title="Not found" lead="That documentation page does not exist." />
        <DashPanel>
          <div className="dash-empty">
            <Link href="/app/docs">Back to docs</Link>
          </div>
        </DashPanel>
      </DashPage>
    );
  }

  const doc = getDoc(slug);
  if (!doc) {
    return (
      <DashPage>
        <DashHeader eyebrow="Docs" title="Not found" />
        <DashPanel>
          <div className="dash-empty">
            <Link href="/app/docs">Back to docs</Link>
          </div>
        </DashPanel>
      </DashPage>
    );
  }

  const idx = DOC_ENTRIES.findIndex((d) => d.slug === doc.slug);
  const prev = idx > 0 ? DOC_ENTRIES[idx - 1] : null;
  const next = idx < DOC_ENTRIES.length - 1 ? DOC_ENTRIES[idx + 1] : null;

  return (
    <DashPage className="docs-shell">
      <DashHeader
        eyebrow={doc.eyebrow}
        title={doc.title}
        lead={doc.summary}
        actions={
          <Link href="/app/docs" className="docs-back">
            All docs
          </Link>
        }
      />

      <div className="docs-layout">
        <aside className="docs-toc" aria-label="Documentation sections">
          <p className="docs-toc-label">Contents</p>
          <nav className="docs-toc-nav">
            {DOC_ENTRIES.map((entry) => (
              <Link
                key={entry.slug}
                href={`/app/docs/${entry.slug}`}
                className={`docs-toc-link${entry.slug === doc.slug ? " is-active" : ""}`}
              >
                {entry.title}
              </Link>
            ))}
          </nav>
        </aside>

        <div className="docs-article-wrap">
          <DocsMarkdown markdown={doc.markdown} />

          <div className="docs-pager">
            {prev ? (
              <Link href={`/app/docs/${prev.slug}`} className="docs-pager-link">
                <span>Previous</span>
                <strong>{prev.title}</strong>
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link href={`/app/docs/${next.slug}`} className="docs-pager-link docs-pager-link--next">
                <span>Next</span>
                <strong>{next.title}</strong>
              </Link>
            ) : (
              <span />
            )}
          </div>
        </div>
      </div>
    </DashPage>
  );
}
