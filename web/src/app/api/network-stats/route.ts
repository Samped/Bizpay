import { NextResponse } from "next/server";
import { getNetworkProofMetrics } from "@/lib/network-proof";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const metrics = await getNetworkProofMetrics();
  if (!metrics) {
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
  return NextResponse.json(metrics, {
    headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" },
  });
}
