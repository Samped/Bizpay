import { NextResponse } from "next/server";
import { verifyEmailOtp } from "@/lib/auth/otp";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string; code?: string; intent?: string };
    const intent = body.intent === "start" ? "start" : "signin";
    const result = await verifyEmailOtp(String(body.email || ""), String(body.code || ""), intent);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Verification failed" },
      { status: 400 },
    );
  }
}
