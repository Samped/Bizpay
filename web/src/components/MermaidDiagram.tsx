"use client";

import { useEffect, useId, useState } from "react";

type MermaidApi = {
  initialize: (config: Record<string, unknown>) => void;
  render: (id: string, code: string) => Promise<{ svg: string }>;
};

declare global {
  interface Window {
    mermaid?: MermaidApi;
  }
}

let mermaidLoader: Promise<MermaidApi> | null = null;
let initialized = false;
let renderQueue: Promise<void> = Promise.resolve();

function enqueueRender<T>(task: () => Promise<T>): Promise<T> {
  const run = renderQueue.then(task, task);
  renderQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function loadMermaid() {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("no window"));
  }
  if (window.mermaid) return Promise.resolve(window.mermaid);
  if (mermaidLoader) return mermaidLoader;

  mermaidLoader = new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error("mermaid load timeout")), 12000);

    const finish = (api: MermaidApi | undefined, err?: Error) => {
      window.clearTimeout(timeout);
      if (api) resolve(api);
      else reject(err || new Error("mermaid missing"));
    };

    const existing = document.querySelector<HTMLScriptElement>("script[data-bizpay-mermaid]");
    if (existing) {
      if (window.mermaid) {
        finish(window.mermaid);
        return;
      }
      existing.addEventListener("load", () => finish(window.mermaid));
      existing.addEventListener("error", () => finish(undefined, new Error("mermaid script failed")));
      return;
    }

    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js";
    script.async = true;
    script.dataset.bizpayMermaid = "1";
    script.onload = () => finish(window.mermaid);
    script.onerror = () => finish(undefined, new Error("Failed to load mermaid CDN"));
    document.head.appendChild(script);
  });

  return mermaidLoader;
}

function ensureInit(mermaid: MermaidApi) {
  if (initialized) return;
  mermaid.initialize({
    startOnLoad: false,
    theme: "base",
    securityLevel: "loose",
    fontFamily: "DM Sans, sans-serif",
    themeVariables: {
      background: "#ffffff",
      primaryColor: "#f5f5f5",
      primaryTextColor: "#0a0a0a",
      primaryBorderColor: "#0a0a0a",
      secondaryColor: "#ffffff",
      secondaryTextColor: "#0a0a0a",
      secondaryBorderColor: "#d4d4d4",
      tertiaryColor: "#fafafa",
      tertiaryTextColor: "#0a0a0a",
      tertiaryBorderColor: "#e5e5e5",
      lineColor: "#525252",
      textColor: "#0a0a0a",
      mainBkg: "#f5f5f5",
      nodeBorder: "#0a0a0a",
      clusterBkg: "#fafafa",
      clusterBorder: "#d4d4d4",
      titleColor: "#0a0a0a",
      edgeLabelBackground: "#ffffff",
      actorBkg: "#f5f5f5",
      actorBorder: "#0a0a0a",
      actorTextColor: "#0a0a0a",
      signalColor: "#0a0a0a",
      signalTextColor: "#0a0a0a",
      labelBoxBkgColor: "#ffffff",
      labelBoxBorderColor: "#0a0a0a",
      labelTextColor: "#0a0a0a",
      loopTextColor: "#0a0a0a",
      noteBkgColor: "#fafafa",
      noteTextColor: "#0a0a0a",
      noteBorderColor: "#d4d4d4",
      activationBkgColor: "#e5e5e5",
      activationBorderColor: "#0a0a0a",
      sequenceNumberColor: "#ffffff",
    },
  });
  initialized = true;
}

export function MermaidDiagram({ code }: { code: string }) {
  const reactId = useId().replace(/:/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSvg(null);
    setFailed(false);

    async function draw() {
      try {
        const mermaid = await loadMermaid();
        if (cancelled) return;
        ensureInit(mermaid);
        const result = await enqueueRender(async () => {
          const renderId = `bizpay-mmd-${reactId}-${Math.random().toString(36).slice(2, 8)}`;
          return mermaid.render(renderId, code.trim());
        });
        if (!cancelled) setSvg(result.svg);
      } catch {
        if (!cancelled) setFailed(true);
      }
    }

    void draw();
    return () => {
      cancelled = true;
    };
  }, [code, reactId]);

  if (failed) {
    return (
      <div className="docs-mermaid-wrap">
        <p className="docs-mermaid-label">Diagram source</p>
        <pre className="docs-mermaid-source">
          <code>{code}</code>
        </pre>
      </div>
    );
  }

  return (
    <div className="docs-mermaid-wrap">
      <p className="docs-mermaid-label">Diagram</p>
      {svg ? (
        <div className="docs-mermaid is-ready" dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <div className="docs-mermaid">
          <p className="docs-mermaid-loading">Rendering diagram…</p>
        </div>
      )}
    </div>
  );
}
// tune-26
