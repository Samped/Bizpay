import { NextResponse } from "next/server";
import { completeCompanyOnboarding } from "@/lib/auth/onboarding";
import { requireSessionUser } from "@/lib/auth/session";

export async function POST(req: Request) {
  try {
    const user = await requireSessionUser();
    const body = (await req.json()) as Record<string, string>;
    const org = completeCompanyOnboarding(user.id, {
      name: String(body.name || ""),
      legalName: String(body.legalName || ""),
      businessType: String(body.businessType || ""),
      industry: String(body.industry || ""),
      country: String(body.country || ""),
      website: String(body.website || ""),
      socialUrl: String(body.socialUrl || ""),
    });
    return NextResponse.json({ ok: true, org, redirect: "/app" });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Could not save";
    const status = msg === "Unauthorized" ? 401 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
