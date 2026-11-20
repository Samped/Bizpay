import Link from "next/link";
import { notFound } from "next/navigation";
import { DocsMarkdown } from "@/components/DocsMarkdown";
import { PublicDocsChrome } from "@/components/PublicDocsChrome";
import { DOC_ENTRIES, getDoc, isDocSlug } from "@/lib/docs-catalog";

export function generateStaticParams() {
  return DOC_ENTRIES.map((d) => ({ slug: d.slug }));
}

export default async function PublicDocArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!isDocSlug(slug)) notFound();
  const doc = getDoc(slug);
  if (!doc) notFound();

  const idx = DOC_ENTRIES.findIndex((d) => d.slug === doc.slug);
  const prev = idx > 0 ? DOC_ENTRIES[idx - 1] : null;
  const next = idx < DOC_ENTRIES.length - 1 ? DOC_ENTRIES[idx + 1] : null;

  return (
    <PublicDocsChrome>
      <div className="docs-shell public-docs-body">
        <header className="dash-header">
          <div>
            <p className="dash-eyebrow">{doc.eyebrow}</p>
            <h1 className="dash-title">{doc.title}</h1>
            <p className="dash-lead">{doc.summary}</p>
          </div>
          <div className="dash-actions">
            <Link href="/docs" className="docs-back">
              All docs
            </Link>
          </div>
        </header>

        <div className="docs-layout">
          <aside className="docs-toc" aria-label="Documentation sections">
            <p className="docs-toc-label">Contents</p>
            <nav className="docs-toc-nav">
              {DOC_ENTRIES.map((entry) => (
                <Link
                  key={entry.slug}
                  href={`/docs/${entry.slug}`}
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
                <Link href={`/docs/${prev.slug}`} className="docs-pager-link">
                  <span>Previous</span>
                  <strong>{prev.title}</strong>
                </Link>
              ) : (
                <span />
              )}
              {next ? (
                <Link href={`/docs/${next.slug}`} className="docs-pager-link docs-pager-link--next">
                  <span>Next</span>
                  <strong>{next.title}</strong>
                </Link>
              ) : (
                <span />
              )}
            </div>
          </div>
        </div>
      </div>
    </PublicDocsChrome>
  );
}
