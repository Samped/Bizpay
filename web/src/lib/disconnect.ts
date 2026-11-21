import type { Connector } from "wagmi";

/**
 * Wallet extensions (esp. injected) often hang on `disconnect` RPC.
 * Race the call and swallow timeouts so the UI can still sign out.
 */
export async function safeDisconnect(
  disconnectAsync: (args?: { connector?: Connector }) => Promise<void>,
  connectors: readonly Connector[] = [],
  timeoutMs = 2000,
): Promise<void> {
  const withTimeout = (p: Promise<void>) =>
    Promise.race([
      p.catch(() => undefined),
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, timeoutMs);
      }),
    ]);

  await withTimeout(disconnectAsync());

  for (const connector of connectors) {
    await withTimeout(disconnectAsync({ connector }));
  }
}
