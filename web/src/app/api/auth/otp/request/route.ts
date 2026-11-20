import { NextResponse } from "next/server";
import { requestEmailOtp } from "@/lib/auth/otp";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string };
    const result = await requestEmailOtp(String(body.email || ""));
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Could not send code" },
      { status: 400 },
    );
  }
}
