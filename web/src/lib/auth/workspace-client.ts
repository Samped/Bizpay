import type { BusinessType } from "./constants";

const keyFor = (privyUserId: string) => `bizpay:org:${privyUserId}`;

export type OrgProfile = {
  name: string;
  legalName: string | null;
  businessType: BusinessType;
  industry: string | null;
  country: string;
  website: string | null;
  socialUrl: string | null;
  onboardingCompletedAt: string;
};

export function readOrgProfile(privyUserId: string): OrgProfile | null {
  try {
    const raw = localStorage.getItem(keyFor(privyUserId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OrgProfile;
    if (!parsed?.name || !parsed?.onboardingCompletedAt) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveOrgProfile(privyUserId: string, profile: OrgProfile) {
  localStorage.setItem(keyFor(privyUserId), JSON.stringify(profile));
}

export function clearOrgProfile(privyUserId: string) {
  localStorage.removeItem(keyFor(privyUserId));
}

type AccessTokenFn = () => Promise<string | null | undefined>;

async function withAccessToken(getAccessToken: AccessTokenFn) {
  const token = await getAccessToken();
  if (!token) throw new Error("Not signed in");
  return token;
}

export async function fetchOrgProfile(
  privyUserId: string,
  getAccessToken: AccessTokenFn,
): Promise<OrgProfile | null> {
  const cached = readOrgProfile(privyUserId);
  try {
    const token = await withAccessToken(getAccessToken);
    const res = await fetch("/api/org", {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (res.status === 503) {
      // Server secret missing — keep using local cache in local/dev.
      return cached;
    }
    if (!res.ok) {
      if (res.status === 401) return cached;
      return cached;
    }
    const data = (await res.json()) as { org: OrgProfile | null };
    if (data.org?.onboardingCompletedAt) {
      saveOrgProfile(privyUserId, data.org);
      return data.org;
    }
    // Migrate a completed local-only profile up to Privy once.
    if (cached?.onboardingCompletedAt) {
      try {
        return await persistOrgProfile(privyUserId, cached, async () => token);
      } catch {
        return cached;
      }
    }
    return null;
  } catch {
    return cached;
  }
}

export async function persistOrgProfile(
  privyUserId: string,
  profile: OrgProfile,
  getAccessToken: AccessTokenFn,
): Promise<OrgProfile> {
  // Optimistic local write so shell/overview can read immediately.
  saveOrgProfile(privyUserId, profile);
  const token = await withAccessToken(getAccessToken);
  const res = await fetch("/api/org", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(profile),
  });
  const data = (await res.json().catch(() => ({}))) as { org?: OrgProfile; error?: string };
  if (!res.ok) {
    throw new Error(data.error || "Could not save company profile");
  }
  if (data.org) {
    saveOrgProfile(privyUserId, data.org);
    return data.org;
  }
  return profile;
}
