import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";
import { awardPoints } from "@/lib/points/ledger";
import { createNotification } from "@/lib/realtime/notifications";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const { id } = await params;

    if (!["VERIFIED", "REVIEWER", "MODERATOR", "ADMIN"].includes(user.role)) {
      return NextResponse.json(
        { error: "Only verified peers can formally endorse publications." },
        { status: 403 }
      );
    }

    const article = await prisma.article.findUnique({ where: { id } });
    if (!article) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    if (article.authorId === user.id) {
      return NextResponse.json({ error: "You cannot endorse your own publication." }, { status: 400 });
    }

    const existing = await prisma.endorsement.findUnique({
      where: { articleId_endorserId: { articleId: id, endorserId: user.id } },
    });
    if (existing) {
      return NextResponse.json({ error: "You already endorsed this publication." }, { status: 409 });
    }

    await prisma.endorsement.create({
      data: { articleId: id, endorserId: user.id },
    });

    const points = await awardPoints({
      userId: article.authorId,
      reason: "VERIFIED_PEER_ENDORSEMENT",
      refType: "ARTICLE",
      refId: article.id,
      actorId: user.id,
    });

    await createNotification({
      userId: article.authorId,
      actorId: user.id,
      type: "ENDORSEMENT",
      title: `${user.profile?.displayName || user.handle} endorsed "${article.title}"`,
      linkUrl: `/articles/${article.slug}`,
      entityType: "ARTICLE",
      entityId: article.id,
    });

    return NextResponse.json({ ok: true, points });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Endorsement failed" }, { status: 500 });
  }
}
