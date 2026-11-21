import { connectorsForWallets } from "@rainbow-me/rainbowkit";
import {
  argentWallet,
  binanceWallet,
  bitgetWallet,
  braveWallet,
  bybitWallet,
  coinbaseWallet,
  frameWallet,
  geminiWallet,
  injectedWallet,
  ledgerWallet,
  okxWallet,
  phantomWallet,
  rabbyWallet,
  rainbowWallet,
  safeWallet,
  trustWallet,
  walletConnectWallet,
  zerionWallet,
} from "@rainbow-me/rainbowkit/wallets";
import type { Chain } from "viem";
import { createConfig, http, type Transport } from "wagmi";
import { networks, walletConnectProjectId } from "./env";

const appName = "Bizpay";
const appDescription = "Programmable B2B supplier payments with on-chain escrow";

/**
 * WalletConnect Cloud project id unlocks QR / mobile / 300+ wallets.
 * Without a real id, only injected browser wallets are registered —
 * fake ids make WalletConnect hang on "Retry".
 */
export const hasWalletConnect = Boolean(
  walletConnectProjectId && !/^0+$/.test(walletConnectProjectId),
);

const projectId = hasWalletConnect
  ? walletConnectProjectId!
  : "00000000000000000000000000000000";

/**
 * Prefer injected / extension wallets. Avoid metaMaskWallet (MetaMask SDK)
 * which fails in this web build and surfaces as endless Retry.
 */
const walletGroups = hasWalletConnect
  ? [
      {
        groupName: "Recommended",
        wallets: [
          injectedWallet,
          rabbyWallet,
          rainbowWallet,
          coinbaseWallet,
          walletConnectWallet,
        ],
      },
      {
        groupName: "Institutional",
        wallets: [ledgerWallet, safeWallet, geminiWallet],
      },
      {
        groupName: "Exchanges & apps",
        wallets: [
          okxWallet,
          binanceWallet,
          bybitWallet,
          bitgetWallet,
          trustWallet,
          phantomWallet,
          argentWallet,
          braveWallet,
          frameWallet,
          zerionWallet,
        ],
      },
    ]
  : [
      {
        // Injected-only when no WalletConnect project id — avoids Retry loops from WC/SDK.
        groupName: "Browser wallet",
        wallets: [injectedWallet],
      },
    ];

const connectors = connectorsForWallets(walletGroups, {
  appName,
  appDescription,
  projectId,
});

const chains = networks.map((n) => n.chain) as [Chain, ...Chain[]];

export const wagmiConfig = createConfig({
  chains,
  connectors,
  transports: Object.fromEntries(chains.map((c) => [c.id, http()])) as Record<number, Transport>,
  ssr: true,
});
