import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/session";
import { ArticlePinCard } from "@/components/feed/ArticlePinCard";
import { FollowButton } from "@/components/profile/FollowButton";

export const dynamic = "force-dynamic";

export default async function SubjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const viewer = await getCurrentUser();

  const category = await prisma.category.findUnique({ where: { slug } });
  if (!category) notFound();

  const [articles, subjectFollow] = await Promise.all([
    prisma.article.findMany({
      where: { categoryId: category.id, status: "PUBLISHED" },
      orderBy: { publishedAt: "desc" },
      include: {
        author: {
          select: {
            id: true,
            handle: true,
            role: true,
            profile: { select: { displayName: true, institution: true, avatarUrl: true } },
          },
        },
        category: { select: { id: true, name: true, slug: true } },
        coverVisual: true,
        aiSummary: { select: { gist: true } },
      },
    }),
    viewer
      ? prisma.subjectFollow.findUnique({
          where: { userId_categoryId: { userId: viewer.id, categoryId: category.id } },
        })
      : null,
  ]);

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-hairline bg-surface p-7 shadow-card">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-accent">Subject Shelf</p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-ink">{category.name}</h1>
          {category.description && (
            <p className="mt-1 max-w-2xl text-sm text-ink-muted">{category.description}</p>
          )}
        </div>
        {viewer && (
          <FollowButton
            kind="CATEGORY"
            targetId={category.id}
            initialFollowing={Boolean(subjectFollow)}
          />
        )}
      </section>

      <div className="columns-1 gap-6 sm:columns-2 lg:columns-3 xl:columns-4">
        {articles.map((a, i) => (
          <ArticlePinCard key={a.id} article={a} index={i} />
        ))}
      </div>
    </div>
  );
}
