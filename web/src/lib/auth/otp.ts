import { randomInt } from "crypto";
import { getStore, saveStore, uid, type BizOrg, type BizUser } from "./store";
import { createSession, hashToken } from "./session";

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export async function requestEmailOtp(email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized || !normalized.includes("@") || !normalized.includes(".")) {
    throw new Error("Valid email required");
  }

  const code = String(randomInt(100000, 999999));
  const store = getStore();
  const now = Date.now();

  store.challenges = store.challenges.map((c) =>
    c.email === normalized && !c.consumedAt ? { ...c, consumedAt: new Date().toISOString() } : c,
  );

  store.challenges.push({
    email: normalized,
    codeHash: hashToken(code),
    expiresAt: new Date(now + OTP_TTL_MS).toISOString(),
    attempts: 0,
    consumedAt: null,
  });
  saveStore(store);

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (resendKey && from) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [normalized],
        subject: "Your Bizpay sign-in code",
        text: `Your Bizpay code is ${code}. It expires in 10 minutes.`,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Could not send email (${res.status}): ${body.slice(0, 160)}`);
    }
    console.info(`[bizpay:otp] emailed code to ${normalized}`);
    return { emailed: true as const, email: normalized, expiresInSec: OTP_TTL_MS / 1000 };
  }

  console.info(`[bizpay:otp] ${normalized} → ${code} (mail not configured)`);
  return {
    emailed: false as const,
    email: normalized,
    expiresInSec: OTP_TTL_MS / 1000,
    devCode: code,
  };
}

export async function verifyEmailOtp(email: string, code: string, intent: "signin" | "start") {
  const normalized = normalizeEmail(email);
  const store = getStore();
  const challenge = [...store.challenges]
    .reverse()
    .find((c) => c.email === normalized && !c.consumedAt && new Date(c.expiresAt) > new Date());

  if (!challenge) throw new Error("Code expired — request a new one");
  if (challenge.attempts >= MAX_ATTEMPTS) {
    challenge.consumedAt = new Date().toISOString();
    saveStore(store);
    throw new Error("Too many attempts — request a new code");
  }

  challenge.attempts += 1;
  if (challenge.codeHash !== hashToken(code.trim())) {
    saveStore(store);
    throw new Error("Invalid code");
  }
  challenge.consumedAt = new Date().toISOString();

  let user = store.users.find((u) => u.email === normalized);
  if (!user) {
    user = {
      id: uid("usr"),
      email: normalized,
      createdAt: new Date().toISOString(),
    } satisfies BizUser;
    store.users.push(user);
  }

  let org = store.orgs.find((o) => o.ownerUserId === user!.id);
  if (!org) {
    const local = normalized.split("@")[0] || "workspace";
    const display =
      local.replace(/[._-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "Workspace";
    org = {
      id: uid("org"),
      ownerUserId: user.id,
      name: `${display}'s workspace`,
      legalName: null,
      businessType: null,
      industry: null,
      country: null,
      website: null,
      socialUrl: null,
      onboardingCompletedAt: null,
      createdAt: new Date().toISOString(),
    } satisfies BizOrg;
    store.orgs.push(org);
  }

  saveStore(store);
  await createSession(user.id);

  const needsOnboarding = !org.onboardingCompletedAt || intent === "start";
  return {
    email: normalized,
    redirect: needsOnboarding && !org.onboardingCompletedAt ? "/app/onboarding" : "/app",
  };
}
