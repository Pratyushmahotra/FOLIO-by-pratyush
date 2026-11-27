import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null });
  }
  return NextResponse.json({
    user: {
      id: user.id,
      handle: user.handle,
      email: user.email,
      phone: user.phone,
      role: user.role,
      messagePolicy: user.messagePolicy,
      termsAcceptedAt: user.termsAcceptedAt,
      profile: user.profile,
    },
  });
}
