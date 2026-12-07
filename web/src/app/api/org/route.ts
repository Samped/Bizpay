import { NextResponse } from "next/server";
import {
  isPrivyServerConfigured,
  normalizeOrgInput,
  readOrgForUser,
  requirePrivyUserId,
  writeOrgForUser,
} from "@/lib/privy-server";

export async function GET(req: Request) {
  try {
    if (!isPrivyServerConfigured()) {
      return NextResponse.json(
        { error: "PRIVY_APP_SECRET is not configured", org: null },
        { status: 503 },
      );
    }
    const userId = await requirePrivyUserId(req);
    const org = await readOrgForUser(userId);
    return NextResponse.json({ org });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Unauthorized";
    const status = msg === "Unauthorized" ? 401 : 500;
    return NextResponse.json({ error: msg, org: null }, { status });
  }
}

export async function POST(req: Request) {
  try {
    if (!isPrivyServerConfigured()) {
      return NextResponse.json(
        { error: "PRIVY_APP_SECRET is not configured" },
        { status: 503 },
      );
    }
    const userId = await requirePrivyUserId(req);
    const body = (await req.json()) as Record<string, unknown>;
    const profile = normalizeOrgInput({
      name: String(body.name || ""),
      legalName: body.legalName == null ? null : String(body.legalName),
      businessType: String(body.businessType || ""),
      industry: body.industry == null ? null : String(body.industry),
      country: String(body.country || ""),
      website: body.website == null ? null : String(body.website),
      socialUrl: body.socialUrl == null ? null : String(body.socialUrl),
      onboardingCompletedAt:
        body.onboardingCompletedAt == null ? null : String(body.onboardingCompletedAt),
    });
    const org = await writeOrgForUser(userId, profile);
    return NextResponse.json({ ok: true, org });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Could not save";
    const status = msg === "Unauthorized" ? 401 : msg.includes("PRIVY_APP_SECRET") ? 503 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
