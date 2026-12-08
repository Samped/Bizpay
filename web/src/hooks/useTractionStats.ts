"use client";

import {
  batchPayoutAbi,
  bizpayEscrowAbi,
  getLogsChunked,
  orgVaultAbi,
  tokenDistributorAbi,
} from "@aevum-kit/aevum";
import { useEffect, useMemo, useState } from "react";
import { parseAbiItem, type Address } from "viem";
import { useAccount, usePublicClient, useReadContract } from "wagmi";
import { useNetwork } from "@/lib/network";

const depositedEvent = parseAbiItem(
  "event Deposited(address indexed org, address indexed from, uint256 amount)",
);
const runCreatedEvent = parseAbiItem(
  "event RunCreated(uint256 indexed runId, address indexed org, bytes32 merkleRoot, uint256 totalAmount, uint256 recipientCount, bytes32 paymentRef)",
);
const payoutProposedEvent = parseAbiItem(
  "event PayoutProposed(uint256 indexed payoutId, address indexed org, address indexed payee, uint256 amount, bytes32 paymentRef, uint8 kind)",
);

function countFromNextId(nextId: bigint | undefined): number | null {
  if (nextId == null) return null;
  if (nextId <= 1n) return 0;
  return Number(nextId - 1n);
}

function listLen(ids: readonly bigint[] | undefined): number | null {
  if (ids == null) return null;
  return ids.length;
}

export function useTractionStats() {
  const { address } = useAccount();
  const { net } = useNetwork();
  const client = usePublicClient({ chainId: net.chain.id });
  const [entities, setEntities] = useState<number | null>(null);
  const [entitiesLoading, setEntitiesLoading] = useState(false);

  const { data: agreementIds, isLoading: loadingAgreements } = useReadContract({
    address: net.escrow,
    abi: bizpayEscrowAbi,
    functionName: "agreementsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.escrow && address) },
  });

  const { data: payoutIds, isLoading: loadingPayouts } = useReadContract({
    address: net.vault,
    abi: orgVaultAbi,
    functionName: "payoutsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.vault && address) },
  });

  const { data: runIds, isLoading: loadingRuns } = useReadContract({
    address: net.batch,
    abi: batchPayoutAbi,
    functionName: "runsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.batch && address) },
  });

  const { data: campaignIds, isLoading: loadingCampaigns } = useReadContract({
    address: net.distributor,
    abi: tokenDistributorAbi,
    functionName: "campaignsOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(net.distributor && address) },
  });

  const { data: nextAgreementId } = useReadContract({
    address: net.escrow,
    abi: bizpayEscrowAbi,
    functionName: "nextAgreementId",
    query: { enabled: Boolean(net.escrow) },
  });

  const { data: nextPayoutId } = useReadContract({
    address: net.vault,
    abi: orgVaultAbi,
    functionName: "nextPayoutId",
    query: { enabled: Boolean(net.vault) },
  });

  const { data: nextRunId } = useReadContract({
    address: net.batch,
    abi: batchPayoutAbi,
    functionName: "nextRunId",
    query: { enabled: Boolean(net.batch) },
  });

  const { data: nextCampaignId } = useReadContract({
    address: net.distributor,
    abi: tokenDistributorAbi,
    functionName: "nextCampaignId",
    query: { enabled: Boolean(net.distributor) },
  });

  useEffect(() => {
    if (!client || (!net.vault && !net.batch)) {
      setEntities(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setEntitiesLoading(true);
      try {
        const latest = await client.getBlockNumber();
        const from = net.deployBlock ?? (latest > 5000n ? latest - 5000n : 0n);
        const orgs = new Set<string>();

        if (net.vault) {
          const deposits = await getLogsChunked(client, {
            address: net.vault,
            event: depositedEvent,
            fromBlock: from,
            toBlock: latest,
          });
          for (const log of deposits) {
            const org = log.args?.org as Address | undefined;
            if (org) orgs.add(org.toLowerCase());
          }
          const proposed = await getLogsChunked(client, {
            address: net.vault,
            event: payoutProposedEvent,
            fromBlock: from,
            toBlock: latest,
          });
          for (const log of proposed) {
            const org = log.args?.org as Address | undefined;
            if (org) orgs.add(org.toLowerCase());
          }
        }

        if (net.batch) {
          const runs = await getLogsChunked(client, {
            address: net.batch,
            event: runCreatedEvent,
            fromBlock: from,
            toBlock: latest,
          });
          for (const log of runs) {
            const org = log.args?.org as Address | undefined;
            if (org) orgs.add(org.toLowerCase());
          }
        }

        if (!cancelled) setEntities(orgs.size);
      } catch (e) {
        console.error("[traction:entities]", e);
        if (!cancelled) setEntities(null);
      } finally {
        if (!cancelled) setEntitiesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, net.vault, net.batch, net.deployBlock]);

  return useMemo(() => {
    const workspace = {
      agreements: address ? listLen(agreementIds) : 0,
      payouts: address ? listLen(payoutIds) : 0,
      payroll: address ? listLen(runIds) : 0,
      campaigns: address ? listLen(campaignIds) : 0,
    };

    const network = {
      agreements: countFromNextId(nextAgreementId),
      payouts: countFromNextId(nextPayoutId),
      payroll: countFromNextId(nextRunId),
      campaigns: countFromNextId(nextCampaignId),
      entities,
    };

    const workspaceTotal =
      (workspace.agreements ?? 0) +
      (workspace.payouts ?? 0) +
      (workspace.payroll ?? 0) +
      (workspace.campaigns ?? 0);

    const loading =
      Boolean(address) &&
      (loadingAgreements || loadingPayouts || loadingRuns || loadingCampaigns || entitiesLoading);

    return { workspace, network, workspaceTotal, loading, entitiesLoading };
  }, [
    address,
    agreementIds,
    payoutIds,
    runIds,
    campaignIds,
    nextAgreementId,
    nextPayoutId,
    nextRunId,
    nextCampaignId,
    entities,
    loadingAgreements,
    loadingPayouts,
    loadingRuns,
    loadingCampaigns,
    entitiesLoading,
  ]);
}
