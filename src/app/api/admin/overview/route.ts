import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireRole } from "@/lib/auth/session";

export async function GET() {
  try {
    await requireRole(["REVIEWER", "MODERATOR", "ADMIN"]);

    const [verifications, reports, users] = await Promise.all([
      prisma.verificationRequest.findMany({
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        take: 40,
        include: {
          user: {
            select: {
              id: true,
              handle: true,
              email: true,
              role: true,
              profile: { select: { displayName: true, institution: true, profession: true } },
            },
          },
        },
      }),
      prisma.report.findMany({
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        take: 40,
        include: {
          reporter: {
            select: { handle: true, profile: { select: { displayName: true } } },
          },
        },
      }),
      prisma.user.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          id: true,
          handle: true,
          role: true,
          profile: { select: { displayName: true, institution: true, pointsTotal: true } },
        },
      }),
    ]);

    return NextResponse.json({ verifications, reports, users });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load moderation queue" }, { status: 500 });
  }
}
