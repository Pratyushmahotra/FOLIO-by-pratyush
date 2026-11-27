import { NextRequest, NextResponse } from "next/server";
import { ArticleStatus, ArticleType, CoverKind, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, getCurrentUser, requireUser } from "@/lib/auth/session";
import { htmlToPlainText, sanitizeConvertedHtml } from "@/lib/conversion/sanitize";
import { estimateReadingTime, slugify } from "@/lib/utils";
import { generateAndCacheArticleSummary } from "@/lib/ai/service";
import { awardPoints } from "@/lib/points/ledger";

const patchSchema = z.object({
  title: z.string().min(3).max(200).optional(),
  subtitle: z.string().max(320).optional(),
  contentHtml: z.string().optional(),
  contentJson: z.unknown().optional(),
  categoryId: z.string().nullable().optional(),
  articleType: z.enum(["ARTICLE", "PAPER", "UPLOADED_DOC"]).optional(),
  tags: z.array(z.string().min(1).max(40)).max(8).optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).optional(),
  allowDownload: z.boolean().optional(),
  sources: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        url: z.string().url().max(500),
      })
    )
    .max(20)
    .optional(),
  cover: z
    .object({
      kind: z.enum(["UPLOAD", "UNSPLASH", "PEXELS", "ICON_GRADIENT", "TYPOGRAPHIC"]),
      imageUrl: z.string().max(1000).nullable().optional(),
      iconName: z.string().max(60).nullable().optional(),
      paletteKey: z.string().max(40).default("sage-linen"),
      aspectRatio: z.string().max(16).default("3/4"),
      altText: z.string().min(3).max(300),
      creditName: z.string().max(120).nullable().optional(),
      creditUrl: z.string().max(400).nullable().optional(),
      license: z.string().max(120).nullable().optional(),
      sourceUrl: z.string().max(400).nullable().optional(),
    })
    .optional(),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();

  const article = await prisma.article.findFirst({
    where: { OR: [{ id }, { slug: id }] },
    include: {
      author: {
        select: {
          id: true,
          handle: true,
          role: true,
          profile: true,
        },
      },
      category: true,
      coverVisual: true,
      aiSummary: true,
      tags: { include: { tag: true } },
      sources: true,
      documents: {
        include: { versions: { orderBy: { versionNum: "desc" }, take: 1 } },
      },
      _count: { select: { endorsements: true, comments: true } },
    },
  });

  if (!article) {
    return NextResponse.json({ error: "Article not found" }, { status: 404 });
  }
  if (article.status !== "PUBLISHED" && article.authorId !== user?.id) {
    return NextResponse.json({ error: "Article is not published" }, { status: 403 });
  }

  return NextResponse.json({ article });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const { id } = await params;
    const existing = await prisma.article.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }
    if (existing.authorId !== user.id && user.role !== "ADMIN" && user.role !== "MODERATOR") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const parsed = patchSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
    }

    const data = parsed.data;
    const nextHtml =
      data.contentHtml !== undefined ? sanitizeConvertedHtml(data.contentHtml) : undefined;
    const nextPlain = nextHtml !== undefined ? htmlToPlainText(nextHtml) : undefined;

    if (data.tags) {
      await prisma.articleTag.deleteMany({ where: { articleId: existing.id } });
      for (const raw of data.tags) {
        const clean = raw.trim().replace(/^#/, "");
        const tSlug = slugify(clean) || "topic";
        const tag = await prisma.tag.upsert({
          where: { slug: tSlug },
          create: { name: clean, slug: tSlug },
          update: {},
        });
        await prisma.articleTag.create({ data: { articleId: existing.id, tagId: tag.id } });
      }
    }

    if (data.sources) {
      await prisma.sourceLink.deleteMany({ where: { articleId: existing.id } });
      for (const s of data.sources) {
        let domain = "external";
        let validated = false;
        try {
          const parsedUrl = new URL(s.url);
          domain = parsedUrl.hostname.replace(/^www\./, "");
          validated = parsedUrl.protocol === "https:" || parsedUrl.protocol === "http:";
        } catch {
          validated = false;
        }
        await prisma.sourceLink.create({
          data: {
            articleId: existing.id,
            title: s.title,
            url: s.url,
            domain,
            validated,
            statusCode: validated ? 200 : null,
          },
        });
      }
    }

    if (data.cover) {
      await prisma.coverVisual.upsert({
        where: { articleId: existing.id },
        create: {
          articleId: existing.id,
          kind: data.cover.kind as CoverKind,
          imageUrl: data.cover.imageUrl ?? null,
          iconName: data.cover.iconName ?? null,
          paletteKey: data.cover.paletteKey,
          aspectRatio: data.cover.aspectRatio,
          altText: data.cover.altText,
          creditName: data.cover.creditName ?? null,
          creditUrl: data.cover.creditUrl ?? null,
          license: data.cover.license ?? null,
          sourceUrl: data.cover.sourceUrl ?? null,
        },
        update: {
          kind: data.cover.kind as CoverKind,
          imageUrl: data.cover.imageUrl ?? null,
          iconName: data.cover.iconName ?? null,
          paletteKey: data.cover.paletteKey,
          aspectRatio: data.cover.aspectRatio,
          altText: data.cover.altText,
          creditName: data.cover.creditName ?? null,
          creditUrl: data.cover.creditUrl ?? null,
          license: data.cover.license ?? null,
          sourceUrl: data.cover.sourceUrl ?? null,
        },
      });
    }

    const becomingPublished =
      data.status === "PUBLISHED" && existing.status !== ArticleStatus.PUBLISHED;

    const updated = await prisma.article.update({
      where: { id: existing.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.subtitle !== undefined ? { subtitle: data.subtitle } : {}),
        ...(nextHtml !== undefined ? { contentHtml: nextHtml } : {}),
        ...(nextPlain !== undefined
          ? { plainText: nextPlain, readingTimeMin: estimateReadingTime(nextPlain || existing.title) }
          : {}),
        ...(data.contentJson !== undefined
          ? { contentJson: data.contentJson as Prisma.InputJsonValue }
          : {}),
        ...(data.categoryId !== undefined ? { categoryId: data.categoryId } : {}),
        ...(data.articleType !== undefined ? { articleType: data.articleType as ArticleType } : {}),
        ...(data.status !== undefined ? { status: data.status as ArticleStatus } : {}),
        ...(data.allowDownload !== undefined ? { allowDownload: data.allowDownload } : {}),
        ...(becomingPublished && !existing.publishedAt ? { publishedAt: new Date() } : {}),
      },
      include: { coverVisual: true, aiSummary: true },
    });

    if (updated.status === "PUBLISHED") {
      await generateAndCacheArticleSummary(updated.id).catch(() => undefined);
      if (becomingPublished && updated.isVerifiedAuthor) {
        await awardPoints({
          userId: existing.authorId,
          reason:
            updated.articleType === "UPLOADED_DOC"
              ? "UPLOAD_VERIFIED_DOCUMENT"
              : "PUBLISH_VERIFIED_ARTICLE",
          refType: "ARTICLE",
          refId: updated.id,
        });
      }
    }

    return NextResponse.json({ ok: true, article: updated });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update article" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const { id } = await params;
    const existing = await prisma.article.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    if (existing.authorId !== user.id && user.role !== "ADMIN" && user.role !== "MODERATOR") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await prisma.article.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }
}
