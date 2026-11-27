import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";
import { createNotification } from "@/lib/realtime/notifications";

const commentSchema = z.object({
  body: z.string().min(2).max(2000),
  parentId: z.string().optional(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const comments = await prisma.comment.findMany({
    where: { articleId: id },
    orderBy: { createdAt: "asc" },
    include: {
      author: {
        select: {
          id: true,
          handle: true,
          role: true,
          profile: { select: { displayName: true, avatarUrl: true } },
        },
      },
    },
  });
  return NextResponse.json({ comments });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const { id } = await params;

    const article = await prisma.article.findUnique({ where: { id } });
    if (!article) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }

    const parsed = commentSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Comment must be 2–2000 characters." }, { status: 400 });
    }

    const comment = await prisma.comment.create({
      data: {
        articleId: id,
        authorId: user.id,
        parentId: parsed.data.parentId ?? null,
        body: parsed.data.body.trim(),
      },
      include: {
        author: {
          select: {
            id: true,
            handle: true,
            role: true,
            profile: { select: { displayName: true, avatarUrl: true } },
          },
        },
      },
    });

    await createNotification({
      userId: article.authorId,
      actorId: user.id,
      type: "COMMENT",
      title: `${user.profile?.displayName || user.handle} commented on "${article.title}"`,
      body: comment.body.slice(0, 120),
      linkUrl: `/articles/${article.slug}`,
      entityType: "ARTICLE",
      entityId: article.id,
    });

    return NextResponse.json({ ok: true, comment }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to post comment" }, { status: 500 });
  }
}
