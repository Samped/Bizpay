import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ user: null }, { status: 401 });
  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      org: user.org
        ? {
            id: user.org.id,
            name: user.org.name,
            onboardingCompletedAt: user.org.onboardingCompletedAt,
          }
        : null,
    },
  });
}
