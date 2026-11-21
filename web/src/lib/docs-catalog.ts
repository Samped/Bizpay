import architectureMd from "../../../docs/ARCHITECTURE.md";
import contractsMd from "../../../docs/CONTRACTS.md";
import integrationsMd from "../../../docs/INTEGRATIONS.md";
import operationsMd from "../../../docs/OPERATIONS.md";
import productMd from "../../../docs/PRODUCT.md";
import railsMd from "../../../docs/RAILS.md";
import docsIndexMd from "../../../docs/README.md";
import securityMd from "../../../docs/SECURITY.md";

export type DocSlug =
  | "overview"
  | "product"
  | "architecture"
  | "contracts"
  | "rails"
  | "security"
  | "operations"
  | "integrations";

export type DocEntry = {
  slug: DocSlug;
  title: string;
  eyebrow: string;
  summary: string;
  audience: string;
  markdown: string;
};

export const DOC_ENTRIES: DocEntry[] = [
  {
    slug: "overview",
    title: "Documentation index",
    eyebrow: "Docs",
    summary: "Reading order, audiences, and the north-star principle for Bizpay enterprise docs.",
    audience: "Everyone",
    markdown: docsIndexMd,
  },
  {
    slug: "product",
    title: "Product model",
    eyebrow: "Product",
    summary: "Rails, personas, payment references, and lifecycle diagrams for programmable payouts.",
    audience: "Product · GTM · Finance leads",
    markdown: productMd,
  },
  {
    slug: "architecture",
    title: "Architecture",
    eyebrow: "Engineering",
    summary: "System context, monorepo layout, trust boundaries, and data-flow patterns.",
    audience: "Engineering",
    markdown: architectureMd,
  },
  {
    slug: "contracts",
    title: "Smart contracts",
    eyebrow: "Protocol",
    summary: "Contract-by-contract reference, enums, state machines, and invariants.",
    audience: "Protocol · Security",
    markdown: contractsMd,
  },
  {
    slug: "rails",
    title: "Operator rails",
    eyebrow: "Operations",
    summary: "Day-to-day playbooks for agreements, vault payouts, payroll, and distributions.",
    audience: "Finance ops",
    markdown: railsMd,
  },
  {
    slug: "security",
    title: "Security model",
    eyebrow: "Security",
    summary: "Authorization matrix, AI boundary, threat model, and incident response sketch.",
    audience: "Security · Compliance",
    markdown: securityMd,
  },
  {
    slug: "operations",
    title: "Operations & deploy",
    eyebrow: "DevOps",
    summary: "Makefile targets, Aevum deploy, env vars, observability, and on-call cheat sheet.",
    audience: "DevOps · Engineering",
    markdown: operationsMd,
  },
  {
    slug: "integrations",
    title: "Integrations",
    eyebrow: "Platform",
    summary: "CSV export, Activity, ERP connectors, webhooks design, and Partner API sketch.",
    audience: "Integrators · Developers",
    markdown: integrationsMd,
  },
];

export function getDoc(slug: string): DocEntry | undefined {
  return DOC_ENTRIES.find((d) => d.slug === slug);
}

export function isDocSlug(value: string): value is DocSlug {
  return DOC_ENTRIES.some((d) => d.slug === value);
}
// tune-23
