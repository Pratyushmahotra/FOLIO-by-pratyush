import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ handle: string }> }
) {
  const { handle } = await params;
  const user = await prisma.user.findUnique({
    where: { handle: handle.toLowerCase() },
    select: { id: true, deletedAt: true },
  });

  if (!user || user.deletedAt) {
    return NextResponse.json({ error: "Member not found" }, { status: 404 });
  }

  const [followers, following] = await Promise.all([
    prisma.follow.findMany({
      where: { followingId: user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        follower: {
          select: {
            id: true,
            handle: true,
            role: true,
            profile: { select: { displayName: true, institution: true, profession: true } },
          },
        },
      },
    }),
    prisma.follow.findMany({
      where: { followerId: user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: {
        following: {
          select: {
            id: true,
            handle: true,
            role: true,
            profile: { select: { displayName: true, institution: true, profession: true } },
          },
        },
      },
    }),
  ]);

  return NextResponse.json({
    followers: followers.map((f) => f.follower),
    following: following.map((f) => f.following),
  });
}
