import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";
import { createNotification } from "@/lib/realtime/notifications";

const followSchema = z.object({
  kind: z.enum(["USER", "CATEGORY", "TAG", "BOARD"]),
  targetId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const parsed = followSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid follow target" }, { status: 400 });
    }

    const { kind, targetId } = parsed.data;

    if (kind === "USER") {
      if (targetId === user.id) {
        return NextResponse.json({ error: "Cannot follow yourself" }, { status: 400 });
      }
      const existing = await prisma.follow.findUnique({
        where: { followerId_followingId: { followerId: user.id, followingId: targetId } },
      });
      if (existing) {
        await prisma.follow.delete({ where: { id: existing.id } });
        return NextResponse.json({ ok: true, following: false });
      }
      await prisma.follow.create({ data: { followerId: user.id, followingId: targetId } });
      await createNotification({
        userId: targetId,
        actorId: user.id,
        type: "FOLLOW",
        title: `${user.profile?.displayName || user.handle} started following you`,
        linkUrl: `/profile/${user.handle}`,
        entityType: "USER",
        entityId: user.id,
      });
      return NextResponse.json({ ok: true, following: true });
    }

    if (kind === "CATEGORY") {
      const existing = await prisma.subjectFollow.findUnique({
        where: { userId_categoryId: { userId: user.id, categoryId: targetId } },
      });
      if (existing) {
        await prisma.subjectFollow.delete({ where: { id: existing.id } });
        return NextResponse.json({ ok: true, following: false });
      }
      await prisma.subjectFollow.create({ data: { userId: user.id, categoryId: targetId } });
      return NextResponse.json({ ok: true, following: true });
    }

    if (kind === "TAG") {
      const existing = await prisma.subjectFollow.findUnique({
        where: { userId_tagId: { userId: user.id, tagId: targetId } },
      });
      if (existing) {
        await prisma.subjectFollow.delete({ where: { id: existing.id } });
        return NextResponse.json({ ok: true, following: false });
      }
      await prisma.subjectFollow.create({ data: { userId: user.id, tagId: targetId } });
      return NextResponse.json({ ok: true, following: true });
    }

    const existing = await prisma.boardFollow.findUnique({
      where: { userId_boardId: { userId: user.id, boardId: targetId } },
    });
    if (existing) {
      await prisma.boardFollow.delete({ where: { id: existing.id } });
      return NextResponse.json({ ok: true, following: false });
    }
    await prisma.boardFollow.create({ data: { userId: user.id, boardId: targetId } });
    return NextResponse.json({ ok: true, following: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Follow action failed" }, { status: 500 });
  }
}
