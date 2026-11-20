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
