"use client";

import { PrivyProvider } from "@privy-io/react-auth";
import "@rainbow-me/rainbowkit/styles.css";
import { RainbowKitProvider, lightTheme, type Theme } from "@rainbow-me/rainbowkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { WagmiProvider } from "wagmi";
import { NetworkProvider, useNetwork } from "@/lib/network";
import { getPrivyAppId, isPrivyConfigured } from "@/lib/privy";
import { wagmiConfig } from "@/lib/wagmi";

/** Wallet extensions often reject disconnect RPCs after a timeout; don't crash the app overlay. */
function ExtensionErrorGuard({ children }: { children: ReactNode }) {
  useEffect(() => {
    const onRejection = (event: PromiseRejectionEvent) => {
      const msg = String(event.reason?.message ?? event.reason ?? "");
      if (/disconnect/i.test(msg) && /timeout|JSON-RPC/i.test(msg)) {
        event.preventDefault();
      }
    };
    window.addEventListener("unhandledrejection", onRejection);
    return () => window.removeEventListener("unhandledrejection", onRejection);
  }, []);
  return children;
}

const rkTheme = {
  ...lightTheme({
    accentColor: "#0a0a0a",
    accentColorForeground: "#ffffff",
    borderRadius: "medium",
    fontStack: "system",
    overlayBlur: "small",
  }),
  fonts: {
    body: 'var(--font-sans), "DM Sans", system-ui, sans-serif',
  },
} as Theme;

function RainbowKit({ children }: { children: ReactNode }) {
  const { net } = useNetwork();
  return (
    <RainbowKitProvider
      initialChain={net.chain}
      locale="en-US"
      theme={rkTheme}
      modalSize="compact"
      coolMode={false}
      appInfo={{ appName: "Bizpay" }}
    >
      {children}
    </RainbowKitProvider>
  );
}

function PrivyGate({ children }: { children: ReactNode }) {
  if (!isPrivyConfigured()) {
    return <>{children}</>;
  }

  return (
    <PrivyProvider
      appId={getPrivyAppId()}
      config={{
        loginMethods: ["email"],
        appearance: {
          theme: "light",
          accentColor: "#0a0a0a",
          logo: "/logo.png",
        },
        embeddedWallets: {
          ethereum: {
            createOnLogin: "users-without-wallets",
          },
        },
      }}
    >
      {children}
    </PrivyProvider>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <PrivyGate>
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={queryClient}>
          <NetworkProvider>
            <ExtensionErrorGuard>
              <RainbowKit>{children}</RainbowKit>
            </ExtensionErrorGuard>
          </NetworkProvider>
        </QueryClientProvider>
      </WagmiProvider>
    </PrivyGate>
  );
}
