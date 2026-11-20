import { BUSINESS_TYPES, type BusinessType } from "./constants";
import { getStore, saveStore } from "./store";

export { BUSINESS_TYPES, COUNTRY_OPTIONS, type BusinessType } from "./constants";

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

export function completeCompanyOnboarding(
  ownerUserId: string,
  input: {
    name: string;
    legalName?: string;
    businessType: string;
    industry?: string;
    country?: string;
    website?: string;
    socialUrl?: string;
  },
) {
  const name = input.name.trim();
  if (name.length < 2) throw new Error("Company name is required");

  const allowed = new Set(BUSINESS_TYPES.map((t) => t.value));
  if (!allowed.has(input.businessType as BusinessType)) {
    throw new Error("Select a business type");
  }

  const country = (input.country || "").trim().toUpperCase().slice(0, 2);
  if (!country) throw new Error("Select the country where the company is registered.");

  const store = getStore();
  const org = store.orgs.find((o) => o.ownerUserId === ownerUserId);
  if (!org) throw new Error("Workspace not found");

  org.name = name;
  org.legalName = (input.legalName || "").trim() || null;
  org.businessType = input.businessType as BusinessType;
  org.industry = (input.industry || "").trim() || null;
  org.country = country;
  org.website = normalizeHttpUrl(input.website);
  org.socialUrl = normalizeHttpUrl(input.socialUrl);
  org.onboardingCompletedAt = new Date().toISOString();

  saveStore(store);
  return org;
}
