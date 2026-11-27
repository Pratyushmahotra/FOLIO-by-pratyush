import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";

const itemSchema = z.object({
  articleId: z.string().min(1),
  note: z.string().max(300).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const { id } = await params;

    const board = await prisma.board.findUnique({ where: { id } });
    if (!board || board.ownerId !== user.id) {
      return NextResponse.json({ error: "Board not found or forbidden" }, { status: 403 });
    }

    const parsed = itemSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid article pin" }, { status: 400 });
    }

    const existing = await prisma.boardItem.findUnique({
      where: { boardId_articleId: { boardId: id, articleId: parsed.data.articleId } },
    });

    if (existing) {
      await prisma.boardItem.delete({ where: { id: existing.id } });
      return NextResponse.json({ ok: true, saved: false });
    }

    const item = await prisma.boardItem.create({
      data: {
        boardId: id,
        articleId: parsed.data.articleId,
        note: parsed.data.note ?? "",
      },
    });
    await prisma.board.update({ where: { id }, data: { updatedAt: new Date() } });
    return NextResponse.json({ ok: true, saved: true, item }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update board" }, { status: 500 });
  }
}
