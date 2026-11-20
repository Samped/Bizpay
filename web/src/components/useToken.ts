"use client";

import { bizpayEscrowAbi, erc20Abi, TUSD8_ADDRESS, TUSD8_DECIMALS } from "@aevum-kit/aevum";
import { useMemo } from "react";
import { useAccount, useReadContract } from "wagmi";
import { useNetwork } from "@/lib/network";

/** Reads the escrow's token + the connected wallet's balance / allowance. */
export function useToken() {
  const { address } = useAccount();
  const { net } = useNetwork();

  const { data: tokenAddr } = useReadContract({
    address: net.escrow,
    abi: bizpayEscrowAbi,
    functionName: "token",
    query: { enabled: Boolean(net.escrow) },
  });

  const token = tokenAddr ?? TUSD8_ADDRESS;

  const { data: balance } = useReadContract({
    address: token,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(token && address) },
  });

  const { data: allowance } = useReadContract({
    address: token,
    abi: erc20Abi,
    functionName: "allowance",
    args: address && net.escrow ? [address, net.escrow] : undefined,
    query: { enabled: Boolean(token && address && net.escrow) },
  });

  return useMemo(
    () => ({
      token,
      decimals: TUSD8_DECIMALS,
      balance,
      allowance,
    }),
    [token, balance, allowance],
  );
}
