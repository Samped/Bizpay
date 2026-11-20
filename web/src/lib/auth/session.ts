import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { getStore, type BizOrg, type BizUser } from "./store";

const COOKIE = "bizpay_session";
const MAX_AGE = 60 * 60 * 24 * 30;

function secret() {
  return process.env.AUTH_SECRET?.trim() || "bizpay-dev-secret-change-me";
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

export function hashToken(value: string) {
  return createHmac("sha256", secret()).update(value).digest("hex");
}

export async function createSession(userId: string) {
  const payload = `${userId}.${Date.now()}`;
  const token = `${payload}.${sign(payload)}`;
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function getSessionUserId(): Promise<string | null> {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length < 3) return null;
  const sig = parts.pop()!;
  const payload = parts.join(".");
  const expected = sign(payload);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  const userId = payload.split(".")[0];
  return userId || null;
}

export async function getSessionUser(): Promise<(BizUser & { org: BizOrg | null }) | null> {
  const userId = await getSessionUserId();
  if (!userId) return null;
  const store = getStore();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return null;
  const org = store.orgs.find((o) => o.ownerUserId === user.id) ?? null;
  return { ...user, org };
}

export async function requireSessionUser() {
  const user = await getSessionUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}
