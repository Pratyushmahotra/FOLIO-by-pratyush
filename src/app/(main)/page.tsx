import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/session";
import { DiscoveryFeed } from "@/components/feed/DiscoveryFeed";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser();

  const [articles, categories, candidates] = await Promise.all([
    prisma.article.findMany({
      where: { status: "PUBLISHED" },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 36,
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
    prisma.category.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, slug: true },
    }),
    prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(user ? { id: { not: user.id } } : {}),
      },
      orderBy: [{ profile: { pointsTotal: "desc" } }],
      take: 6,
      select: {
        id: true,
        handle: true,
        role: true,
        profile: { select: { displayName: true, institution: true, expertise: true } },
      },
    }),
  ]);

  const suggestions = candidates.map((c) => ({
    id: c.id,
    handle: c.handle,
    role: c.role,
    reason: c.profile?.institution
      ? `${c.role === "VERIFIED" ? "Verified · " : ""}${c.profile.institution}`
      : c.profile?.expertise || "Contributor",
    profile: c.profile
      ? { displayName: c.profile.displayName, institution: c.profile.institution }
      : null,
  }));

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-hairline bg-surface px-6 py-7 shadow-card sm:px-8">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl space-y-2">
            <h1 className="font-serif text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              A quiet, visual library for serious writing.
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted sm:text-base">
              Browse curated essays, converted manuscripts, and verified research papers—each
              pinned with its own cover, distilled summary, and open scholarly discussion.
            </p>
          </div>
          <div className="text-xs text-ink-muted">
            {articles.length} curated {articles.length === 1 ? "edition" : "editions"}
          </div>
        </div>
      </section>

      <DiscoveryFeed
        initialArticles={articles}
        categories={categories}
        suggestions={suggestions}
        isSignedIn={Boolean(user)}
      />
    </div>
  );
}
