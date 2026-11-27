import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireRole } from "@/lib/auth/session";
import { awardPoints } from "@/lib/points/ledger";
import { createNotification } from "@/lib/realtime/notifications";

const decisionSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: z.string().max(400).default(""),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin();
    const reviewer = await requireRole(["REVIEWER", "ADMIN"]);
    const { id } = await params;

    const parsed = decisionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid review decision" }, { status: 400 });
    }

    const request = await prisma.verificationRequest.findUnique({ where: { id } });
    if (!request) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }

    await prisma.verificationRequest.update({
      where: { id },
      data: {
        status: parsed.data.decision,
        reviewerId: reviewer.id,
        reviewNote: parsed.data.reviewNote,
        reviewedAt: new Date(),
      },
    });

    if (parsed.data.decision === "APPROVED") {
      await prisma.$transaction([
        prisma.user.updateMany({
          where: { id: request.userId, role: "USER" },
          data: { role: "VERIFIED" },
        }),
        prisma.article.updateMany({
          where: { authorId: request.userId },
          data: { isVerifiedAuthor: true },
        }),
      ]);

      await awardPoints({
        userId: request.userId,
        reason: "FIRST_VERIFICATION_BONUS",
        refType: "VERIFICATION",
        refId: request.id,
        actorId: reviewer.id,
      });

      await createNotification({
        userId: request.userId,
        actorId: reviewer.id,
        type: "VERIFICATION",
        title: "Your researcher verification was approved",
        body: "You now carry the Verified badge and earn credit points on published work.",
        linkUrl: "/settings",
      });
    } else {
      await createNotification({
        userId: request.userId,
        actorId: reviewer.id,
        type: "VERIFICATION",
        title: "Verification request update",
        body: parsed.data.reviewNote || "Additional credentials are needed for verification.",
        linkUrl: "/settings",
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Verification review failed" }, { status: 500 });
  }
}
