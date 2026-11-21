import { isAddress, type Address, type Chain } from "viem";
import { aevumTestnet } from "@aevum-kit/aevum";

export type NetworkKey = "aevum";

export interface Network {
  key: NetworkKey;
  label: string;
  chain: Chain;
  escrow?: Address;
  registry?: Address;
  controls?: Address;
  vault?: Address;
  batch?: Address;
  distributor?: Address;
  deployBlock?: bigint;
  hasExplorer: boolean;
}

const address = (v: string | undefined): Address | undefined =>
  v && isAddress(v.trim()) ? (v.trim() as Address) : undefined;
const block = (v: string | undefined): bigint | undefined =>
  v && /^\d+$/.test(v.trim()) ? BigInt(v.trim()) : undefined;

const aevum: Network = {
  key: "aevum",
  label: "Aevum testnet",
  chain: aevumTestnet,
  escrow: address(process.env.NEXT_PUBLIC_ESCROW_AEVUM),
  registry: address(process.env.NEXT_PUBLIC_REGISTRY_AEVUM),
  controls: address(process.env.NEXT_PUBLIC_CONTROLS_AEVUM),
  vault: address(process.env.NEXT_PUBLIC_VAULT_AEVUM),
  batch: address(process.env.NEXT_PUBLIC_BATCH_AEVUM),
  distributor: address(process.env.NEXT_PUBLIC_DISTRIBUTOR_AEVUM),
  deployBlock: block(process.env.NEXT_PUBLIC_DEPLOY_BLOCK_AEVUM),
  hasExplorer: true,
};

/** App is Aevum-only; env allowlist is kept for forward-compat but unused networks are ignored. */
export const networks: [Network, ...Network[]] = [aevum];

export const defaultNetwork = networks[0];

export function networkByChainId(chainId: number | undefined): Network | undefined {
  return networks.find((n) => n.chain.id === chainId);
}

export function networkByKey(key: string | null | undefined): Network | undefined {
  return networks.find((n) => n.key === key);
}

export const walletConnectProjectId = process.env.NEXT_PUBLIC_WC_PROJECT_ID || undefined;

export const repoUrl = (
  process.env.NEXT_PUBLIC_REPO_URL?.trim() || "https://github.com/qday-io/aevum-starter-kit"
).replace(/\.git$|\/+$/g, "");
// tune-24
