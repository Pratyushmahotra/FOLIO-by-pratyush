import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE_NAME } from "@/lib/auth/jwt";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";

export async function POST() {
  try {
    await assertSameOrigin();
    const user = await requireUser();

    // Privacy-preserving deletion: revoke sessions, strip PII, mark deletedAt
    await prisma.$transaction([
      prisma.session.deleteMany({ where: { userId: user.id } }),
      prisma.profile.updateMany({
        where: { userId: user.id },
        data: {
          displayName: "Deleted Member",
          bio: "",
          profession: "",
          institution: "",
          expertise: "",
          avatarUrl: null,
          bannerUrl: null,
          linksJson: [],
        },
      }),
      prisma.user.update({
        where: { id: user.id },
        data: {
          email: null,
          phone: null,
          handle: `deleted_${user.id.slice(-8)}`,
          deletedAt: new Date(),
        },
      }),
    ]);

    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("account delete error:", err);
    return NextResponse.json({ error: "Failed to delete account" }, { status: 500 });
  }
}
