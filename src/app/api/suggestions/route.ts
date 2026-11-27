import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/session";

export async function GET() {
  const user = await getCurrentUser();
  const alreadyFollowingIds = user
    ? (
        await prisma.follow.findMany({
          where: { followerId: user.id },
          select: { followingId: true },
        })
      ).map((f) => f.followingId)
    : [];

  const excludeIds = user ? [user.id, ...alreadyFollowingIds] : [];

  const candidates = await prisma.user.findMany({
    where: {
      deletedAt: null,
      id: { notIn: excludeIds },
    },
    take: 12,
    orderBy: [{ profile: { pointsTotal: "desc" } }, { createdAt: "desc" }],
    select: {
      id: true,
      handle: true,
      role: true,
      profile: {
        select: {
          displayName: true,
          profession: true,
          institution: true,
          expertise: true,
          avatarUrl: true,
          pointsTotal: true,
        },
      },
      articles: {
        where: { status: "PUBLISHED" },
        select: { categoryId: true },
        take: 5,
      },
      _count: { select: { followers: true, articles: true } },
    },
  });

  const userInstitution = user?.profile?.institution?.toLowerCase().trim() || "";
  const userExpertise = user?.profile?.expertise?.toLowerCase().trim() || "";

  const ranked = candidates
    .map((c) => {
      let score = c.profile?.pointsTotal || 0;
      let reason = "Active contributor";
      if (userInstitution && c.profile?.institution?.toLowerCase().includes(userInstitution)) {
        score += 100;
        reason = `Shared institution: ${c.profile.institution}`;
      } else if (userExpertise && c.profile?.expertise?.toLowerCase().includes(userExpertise)) {
        score += 75;
        reason = `Shared field: ${c.profile.expertise}`;
      } else if (c.role === "VERIFIED") {
        reason = c.profile?.institution ? `Verified • ${c.profile.institution}` : "Verified researcher";
      }
      return { ...c, score, reason };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  return NextResponse.json({ suggestions: ranked });
}
