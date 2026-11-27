import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/session";
import { ArticleReaderClient } from "@/components/reader/ArticleReaderClient";

export const dynamic = "force-dynamic";

export default async function ArticleDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const viewer = await getCurrentUser();

  const article = await prisma.article.findFirst({
    where: { OR: [{ slug }, { id: slug }] },
    include: {
      author: {
        select: {
          id: true,
          handle: true,
          role: true,
          profile: {
            select: {
              displayName: true,
              profession: true,
              institution: true,
              pointsTotal: true,
            },
          },
        },
      },
      category: { select: { id: true, name: true, slug: true } },
      coverVisual: true,
      aiSummary: { select: { gist: true, provider: true, modelName: true } },
      tags: { include: { tag: { select: { id: true, name: true, slug: true } } } },
      sources: true,
      comments: {
        orderBy: { createdAt: "asc" },
        include: {
          author: {
            select: {
              handle: true,
              role: true,
              profile: { select: { displayName: true } },
            },
          },
        },
      },
      _count: { select: { endorsements: true, comments: true } },
    },
  });

  if (!article || (article.status !== "PUBLISHED" && article.authorId !== viewer?.id)) {
    notFound();
  }

  await prisma.article
    .update({ where: { id: article.id }, data: { viewCount: { increment: 1 } } })
    .catch(() => undefined);

  const [follow, endorsement, related] = await Promise.all([
    viewer
      ? prisma.follow.findUnique({
          where: {
            followerId_followingId: { followerId: viewer.id, followingId: article.authorId },
          },
        })
      : null,
    viewer
      ? prisma.endorsement.findUnique({
          where: { articleId_endorserId: { articleId: article.id, endorserId: viewer.id } },
        })
      : null,
    prisma.article.findMany({
      where: {
        status: "PUBLISHED",
        id: { not: article.id },
        ...(article.categoryId ? { categoryId: article.categoryId } : {}),
      },
      orderBy: { publishedAt: "desc" },
      take: 3,
      select: {
        id: true,
        slug: true,
        title: true,
        readingTimeMin: true,
        coverVisual: true,
      },
    }),
  ]);

  return (
    <ArticleReaderClient
      article={{
        ...article,
        publishedAt: article.publishedAt?.toISOString() ?? null,
      }}
      initialComments={article.comments.map((c) => ({
        id: c.id,
        body: c.body,
        createdAt: c.createdAt.toISOString(),
        author: c.author,
      }))}
      relatedArticles={related}
      viewer={
        viewer
          ? {
              id: viewer.id,
              handle: viewer.handle,
              role: viewer.role,
              termsAcceptedAt: viewer.termsAcceptedAt?.toISOString() ?? null,
            }
          : null
      }
      initialFollowing={Boolean(follow)}
      initialEndorsed={Boolean(endorsement)}
    />
  );
}
