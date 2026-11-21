import type { ReactNode } from "react";

export function DashPage({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`dash ${className}`.trim()}>{children}</div>;
}

export function DashHeader({
  eyebrow,
  title,
  lead,
  actions,
}: {
  eyebrow?: string;
  title: string;
  lead?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="dash-header">
      <div>
        {eyebrow ? <p className="dash-eyebrow">{eyebrow}</p> : null}
        <h1 className="dash-title">{title}</h1>
        {lead ? <p className="dash-lead">{lead}</p> : null}
      </div>
      {actions ? <div className="dash-actions">{actions}</div> : null}
    </header>
  );
}

export function DashPanel({
  title,
  action,
  children,
  className = "",
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`dash-panel ${className}`.trim()}>
      {title ? (
        <div className="dash-panel-head">
          <h2>{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function DashEmpty({ children }: { children: ReactNode }) {
  return <div className="dash-empty">{children}</div>;
}

export function DashStatus({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "ok" | "wait" | "bad" | "neutral";
}) {
  return <span className={`dash-status dash-status--${tone}`}>{children}</span>;
}
// tune-28
