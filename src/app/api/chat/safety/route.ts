import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";

const safetySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("BLOCK"), targetUserId: z.string().min(1) }),
  z.object({ action: z.literal("MUTE"), targetUserId: z.string().min(1) }),
  z.object({
    action: z.literal("REACT"),
    messageId: z.string().min(1),
    emoji: z.string().min(1).max(16),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const parsed = safetySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid safety action" }, { status: 400 });
    }

    const d = parsed.data;
    if (d.action === "BLOCK") {
      const existing = await prisma.block.findUnique({
        where: { blockerId_blockedId: { blockerId: user.id, blockedId: d.targetUserId } },
      });
      if (existing) {
        await prisma.block.delete({ where: { id: existing.id } });
        return NextResponse.json({ ok: true, blocked: false });
      }
      await prisma.block.create({ data: { blockerId: user.id, blockedId: d.targetUserId } });
      return NextResponse.json({ ok: true, blocked: true });
    }

    if (d.action === "MUTE") {
      const existing = await prisma.mute.findUnique({
        where: { muterId_mutedId: { muterId: user.id, mutedId: d.targetUserId } },
      });
      if (existing) {
        await prisma.mute.delete({ where: { id: existing.id } });
        return NextResponse.json({ ok: true, muted: false });
      }
      await prisma.mute.create({ data: { muterId: user.id, mutedId: d.targetUserId } });
      return NextResponse.json({ ok: true, muted: true });
    }

    const existingReact = await prisma.messageReaction.findUnique({
      where: {
        messageId_userId_emoji: {
          messageId: d.messageId,
          userId: user.id,
          emoji: d.emoji,
        },
      },
    });
    if (existingReact) {
      await prisma.messageReaction.delete({ where: { id: existingReact.id } });
      return NextResponse.json({ ok: true, reacted: false });
    }
    await prisma.messageReaction.create({
      data: { messageId: d.messageId, userId: user.id, emoji: d.emoji },
    });
    return NextResponse.json({ ok: true, reacted: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Action failed" }, { status: 500 });
  }
}
