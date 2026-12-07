import { PrivyClient } from "@privy-io/server-auth";
import { getPrivyAppId } from "@/lib/privy";
import type { OrgProfile } from "@/lib/auth/workspace-client";
import { BUSINESS_TYPES, type BusinessType } from "@/lib/auth/constants";

const META_KEY = "bizpayOrg";

export function getPrivyAppSecret() {
  return (process.env.PRIVY_APP_SECRET || "").trim();
}

export function isPrivyServerConfigured() {
  return Boolean(getPrivyAppId() && getPrivyAppSecret());
}

let client: PrivyClient | null = null;

export function getPrivyServerClient() {
  if (!isPrivyServerConfigured()) {
    throw new Error("PRIVY_APP_SECRET is not configured");
  }
  if (!client) {
    client = new PrivyClient(getPrivyAppId(), getPrivyAppSecret());
  }
  return client;
}

export function parseBearerToken(req: Request): string | null {
  const header = req.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

export async function requirePrivyUserId(req: Request): Promise<string> {
  const token = parseBearerToken(req);
  if (!token) throw new Error("Unauthorized");
  const privy = getPrivyServerClient();
  const claims = await privy.verifyAuthToken(token);
  if (!claims.userId) throw new Error("Unauthorized");
  return claims.userId;
}

export function orgFromMetadata(meta: Record<string, unknown> | null | undefined): OrgProfile | null {
  if (!meta) return null;
  const raw = meta[META_KEY];
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as OrgProfile;
    if (!parsed?.name || !parsed?.onboardingCompletedAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function normalizeOrgInput(input: {
  name?: string;
  legalName?: string | null;
  businessType?: string;
  industry?: string | null;
  country?: string;
  website?: string | null;
  socialUrl?: string | null;
  onboardingCompletedAt?: string | null;
}): OrgProfile {
  const name = String(input.name || "").trim();
  if (name.length < 2) throw new Error("Company name is required");

  const allowed = new Set(BUSINESS_TYPES.map((t) => t.value));
  const businessType = (input.businessType || "startup") as BusinessType;
  if (!allowed.has(businessType)) throw new Error("Select a business type");

  const country = String(input.country || "")
    .trim()
    .toUpperCase()
    .slice(0, 2);
  if (!country) throw new Error("Select the country where the company is registered.");

  return {
    name,
    legalName: String(input.legalName || "").trim() || null,
    businessType,
    industry: String(input.industry || "").trim() || null,
    country,
    website: normalizeHttpUrl(input.website),
    socialUrl: normalizeHttpUrl(input.socialUrl),
    onboardingCompletedAt: input.onboardingCompletedAt || new Date().toISOString(),
  };
}

function normalizeHttpUrl(raw?: string | null) {
  const v = (raw || "").trim();
  if (!v) return null;
  const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withProto);
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export async function readOrgForUser(userId: string): Promise<OrgProfile | null> {
  const privy = getPrivyServerClient();
  const user = await privy.getUser(userId);
  return orgFromMetadata((user.customMetadata || null) as Record<string, unknown> | null);
}

export async function writeOrgForUser(userId: string, profile: OrgProfile): Promise<OrgProfile> {
  const privy = getPrivyServerClient();
  const existing = await privy.getUser(userId);
  const prev = (existing.customMetadata || {}) as Record<string, string | number | boolean>;
  await privy.setCustomMetadata(userId, {
    ...prev,
    [META_KEY]: JSON.stringify(profile),
  });
  return profile;
}
