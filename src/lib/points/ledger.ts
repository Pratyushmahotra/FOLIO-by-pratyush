import { prisma } from "@/lib/prisma";
import { POINTS_CONFIG, PointReasonCode } from "@/lib/points/config";

export interface AwardPointsInput {
  userId: string;
  reason: PointReasonCode;
  refType: string;
  refId: string;
  actorId?: string | null;
}

/**
 * Awards credit points atomically while enforcing:
 * - No self-endorsement / self-citation
 * - Deduplication via unique `dedupeKey`
 * - Per-rule daily cap to prevent gaming
 */
export async function awardPoints(input: AwardPointsInput): Promise<{
  awarded: boolean;
  delta: number;
  reason?: string;
}> {
  if (input.actorId && input.actorId === input.userId) {
    return { awarded: false, delta: 0, reason: "Self-action cannot earn points." };
  }

  const rule = POINTS_CONFIG.rules[input.reason];
  const dedupeKey = `${rule.code}:${input.userId}:${input.refType}:${input.refId}:${input.actorId ?? "system"}`;

  const existing = await prisma.pointsLedger.findUnique({ where: { dedupeKey } });
  if (existing) {
    return { awarded: false, delta: 0, reason: "Already credited." };
  }

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const countToday = await prisma.pointsLedger.count({
    where: {
      userId: input.userId,
      reasonCode: rule.code,
      createdAt: { gte: startOfDay },
    },
  });

  if (countToday >= rule.dailyCap) {
    return { awarded: false, delta: 0, reason: "Daily cap reached for this contribution type." };
  }

  await prisma.$transaction([
    prisma.pointsLedger.create({
      data: {
        userId: input.userId,
        delta: rule.delta,
        reasonCode: rule.code,
        label: rule.label,
        refType: input.refType,
        refId: input.refId,
        actorId: input.actorId ?? null,
        dedupeKey,
      },
    }),
    prisma.profile.updateMany({
      where: { userId: input.userId },
      data: { pointsTotal: { increment: rule.delta } },
    }),
  ]);

  return { awarded: true, delta: rule.delta };
}
