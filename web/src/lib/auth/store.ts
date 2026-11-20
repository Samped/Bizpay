import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import type { BusinessType } from "./constants";

export type { BusinessType };

export type BizUser = {
  id: string;
  email: string;
  createdAt: string;
};

export type BizOrg = {
  id: string;
  ownerUserId: string;
  name: string;
  legalName: string | null;
  businessType: BusinessType | null;
  industry: string | null;
  country: string | null;
  website: string | null;
  socialUrl: string | null;
  onboardingCompletedAt: string | null;
  createdAt: string;
};

export type OtpChallenge = {
  email: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
  consumedAt: string | null;
};

type StoreShape = {
  users: BizUser[];
  orgs: BizOrg[];
  challenges: OtpChallenge[];
};

const globalKey = "__bizpay_auth_store__";

type GlobalStore = typeof globalThis & {
  [globalKey]?: StoreShape;
};

function dataPath() {
  return join(process.cwd(), ".data", "auth.json");
}

function empty(): StoreShape {
  return { users: [], orgs: [], challenges: [] };
}

function loadFromDisk(): StoreShape {
  try {
    const path = dataPath();
    if (!existsSync(path)) return empty();
    const raw = readFileSync(path, "utf8");
    const parsed = JSON.parse(raw) as StoreShape;
    return {
      users: parsed.users ?? [],
      orgs: parsed.orgs ?? [],
      challenges: parsed.challenges ?? [],
    };
  } catch {
    return empty();
  }
}

function persist(store: StoreShape) {
  const dir = join(process.cwd(), ".data");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(dataPath(), JSON.stringify(store, null, 2), "utf8");
}

export function getStore(): StoreShape {
  const g = globalThis as GlobalStore;
  if (!g[globalKey]) g[globalKey] = loadFromDisk();
  return g[globalKey]!;
}

export function saveStore(store: StoreShape) {
  const g = globalThis as GlobalStore;
  g[globalKey] = store;
  persist(store);
}

export function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}
