import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { ArticleStatus, ArticleType, CoverKind, Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, getCurrentUser, requireUser } from "@/lib/auth/session";
import { estimateReadingTime, slugify } from "@/lib/utils";
import { sanitizeConvertedHtml, htmlToPlainText } from "@/lib/conversion/sanitize";
import { buildAutoCoverSuggestion } from "@/lib/media/covers";
import { generateAndCacheArticleSummary } from "@/lib/ai/service";
import { awardPoints } from "@/lib/points/ledger";
import { createNotification } from "@/lib/realtime/notifications";

const articleCreateSchema = z.object({
  title: z.string().min(3).max(200),
  subtitle: z.string().max(320).default(""),
  contentJson: z.unknown().optional(),
  contentHtml: z.string().default(""),
  categoryId: z.string().nullable().optional(),
  tags: z.array(z.string().min(1).max(40)).max(8).default([]),
  status: z.enum(["DRAFT", "PUBLISHED"]).default("DRAFT"),
  articleType: z.enum(["ARTICLE", "PAPER", "UPLOADED_DOC"]).default("ARTICLE"),
  allowDownload: z.boolean().default(false),
  sources: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        url: z.string().url().max(500),
      })
    )
    .max(20)
    .default([]),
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

async function validateSourceLink(url: string) {
  try {
    const parsed = new URL(url);
    const domain = parsed.hostname.replace(/^www\./, "");
    const validProtocol = parsed.protocol === "https:" || parsed.protocol === "http:";
    return { domain, validated: validProtocol, statusCode: validProtocol ? 200 : null };
  } catch {
    return { domain: "invalid", validated: false, statusCode: null };
  }
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const feed = sp.get("feed") || "discover";
  const q = sp.get("q")?.trim() || "";
  const category = sp.get("category")?.trim() || "";
  const tag = sp.get("tag")?.trim() || "";
  const authorHandle = sp.get("author")?.trim() || "";
  const verifiedOnly = sp.get("verified") === "true";
  const type = sp.get("type") as ArticleType | null;
  const range = sp.get("range") || "all";

  const user = await getCurrentUser();
  const where: Prisma.ArticleWhereInput = { status: ArticleStatus.PUBLISHED };

  if (feed === "following" && user) {
    const [userFollows, subjectFollows] = await Promise.all([
      prisma.follow.findMany({ where: { followerId: user.id }, select: { followingId: true } }),
      prisma.subjectFollow.findMany({
        where: { userId: user.id },
        select: { categoryId: true, tagId: true },
      }),
    ]);
    const followingIds = userFollows.map((f) => f.followingId);
    const catIds = subjectFollows.map((s) => s.categoryId).filter(Boolean) as string[];
    const tagIds = subjectFollows.map((s) => s.tagId).filter(Boolean) as string[];

    where.OR = [
      { authorId: { in: followingIds } },
      ...(catIds.length ? [{ categoryId: { in: catIds } }] : []),
      ...(tagIds.length ? [{ tags: { some: { tagId: { in: tagIds } } } }] : []),
    ];
  }

  if (q) {
    where.AND = [
      {
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { subtitle: { contains: q, mode: "insensitive" } },
          { plainText: { contains: q, mode: "insensitive" } },
          { author: { profile: { displayName: { contains: q, mode: "insensitive" } } } },
        ],
      },
    ];
  }

  if (category) {
    where.category = { slug: category };
  }
  if (tag) {
    where.tags = { some: { tag: { slug: tag } } };
  }
  if (authorHandle) {
    where.author = { handle: authorHandle };
  }
  if (verifiedOnly) {
    where.isVerifiedAuthor = true;
  }
  if (type && ["ARTICLE", "PAPER", "UPLOADED_DOC"].includes(type)) {
    where.articleType = type;
  }
  if (range === "week") {
    where.publishedAt = { gte: new Date(Date.now() - 7 * 86400_000) };
  } else if (range === "month") {
    where.publishedAt = { gte: new Date(Date.now() - 30 * 86400_000) };
  }

  const articles = await prisma.article.findMany({
    where,
    orderBy:
      feed === "trending"
        ? [{ citationCount: "desc" }, { viewCount: "desc" }]
        : feed === "quiet"
          ? [{ isQuietPick: "desc" }, { publishedAt: "desc" }]
          : [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: 48,
    include: {
      author: {
        select: {
          id: true,
          handle: true,
          role: true,
          profile: { select: { displayName: true, institution: true, avatarUrl: true } },
        },
      },
      category: true,
      coverVisual: true,
      aiSummary: true,
      tags: { include: { tag: true } },
      _count: { select: { endorsements: true, comments: true } },
    },
  });

  return NextResponse.json({ articles });
}

export async function POST(req: NextRequest) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const json = await req.json();
    const parsed = articleCreateSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid article payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const sanitizedHtml = sanitizeConvertedHtml(data.contentHtml);
    const plainText = htmlToPlainText(sanitizedHtml);
    const readingTimeMin = estimateReadingTime(plainText || data.title);
    const baseSlug = slugify(data.title) || "article";
    const slug = `${baseSlug}-${crypto.randomBytes(3).toString("hex")}`;

    const isVerifiedAuthor = ["VERIFIED", "REVIEWER", "MODERATOR", "ADMIN"].includes(user.role);

    // Resolve cover or generate a distinct auto-cover
    const autoCover = buildAutoCoverSuggestion(data.title, data.tags);
    const coverData = data.cover
      ? {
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
        }
      : {
          kind: autoCover.kind as CoverKind,
          paletteKey: autoCover.paletteKey,
          iconName: autoCover.iconName,
          aspectRatio: autoCover.aspectRatio,
          altText: autoCover.altText,
        };

    // Upsert tags cleanly
    const tagRecords = await Promise.all(
      data.tags.map(async (rawTag) => {
        const cleanName = rawTag.trim().replace(/^#/, "");
        const tagSlug = slugify(cleanName) || "topic";
        return prisma.tag.upsert({
          where: { slug: tagSlug },
          create: { name: cleanName, slug: tagSlug },
          update: {},
        });
      })
    );

    const validatedSources = await Promise.all(
      data.sources.map(async (s) => {
        const info = await validateSourceLink(s.url);
        return {
          title: s.title,
          url: s.url,
          domain: info.domain,
          validated: info.validated,
          statusCode: info.statusCode,
        };
      })
    );

    const article = await prisma.article.create({
      data: {
        slug,
        authorId: user.id,
        categoryId: data.categoryId ?? null,
        title: data.title,
        subtitle: data.subtitle,
        contentJson: data.contentJson ? (data.contentJson as Prisma.InputJsonValue) : Prisma.JsonNull,
        contentHtml: sanitizedHtml,
        plainText,
        status: data.status as ArticleStatus,
        articleType: data.articleType as ArticleType,
        readingTimeMin,
        isVerifiedAuthor,
        allowDownload: data.allowDownload,
        publishedAt: data.status === "PUBLISHED" ? new Date() : null,
        coverVisual: { create: coverData },
        tags: {
          create: tagRecords.map((t) => ({ tagId: t.id })),
        },
        sources: {
          create: validatedSources,
        },
      },
      include: {
        coverVisual: true,
        tags: { include: { tag: true } },
        sources: true,
      },
    });

    if (data.status === "PUBLISHED") {
      await generateAndCacheArticleSummary(article.id).catch(() => undefined);

      // Award citation credit when citing another Folio publication
      for (const s of validatedSources) {
        const match = s.url.match(/\/articles\/([a-z0-9-]+)/i);
        if (match?.[1]) {
          const cited = await prisma.article.findUnique({ where: { slug: match[1] } });
          if (cited && cited.authorId !== user.id) {
            await prisma.article.update({
              where: { id: cited.id },
              data: { citationCount: { increment: 1 } },
            });
            await awardPoints({
              userId: cited.authorId,
              reason: "CITATION_RECEIVED",
              refType: "ARTICLE",
              refId: cited.id,
              actorId: user.id,
            });
          }
        }
      }

      if (isVerifiedAuthor) {
        await awardPoints({
          userId: user.id,
          reason:
            data.articleType === "UPLOADED_DOC"
              ? "UPLOAD_VERIFIED_DOCUMENT"
              : "PUBLISH_VERIFIED_ARTICLE",
          refType: "ARTICLE",
          refId: article.id,
        });
      }

      // Notify followers quietly
      const followers = await prisma.follow.findMany({
        where: { followingId: user.id },
        select: { followerId: true },
        take: 100,
      });
      const displayName = user.profile?.displayName || `@${user.handle}`;
      await Promise.all(
        followers.map((f) =>
          createNotification({
            userId: f.followerId,
            actorId: user.id,
            type: "NEW_ARTICLE",
            title: `${displayName} published "${article.title}"`,
            linkUrl: `/articles/${article.slug}`,
            entityType: "ARTICLE",
            entityId: article.id,
          })
        )
      );
    }

    return NextResponse.json({ ok: true, article }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("article create error:", err);
    return NextResponse.json({ error: "Failed to save article" }, { status: 500 });
  }
}
