import Link from "next/link";
import { ArticleStatus, ArticleType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ArticlePinCard } from "@/components/feed/ArticlePinCard";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const sp = await searchParams;
  const q = sp.q?.trim() || "";
  const category = sp.category || "";
  const tag = sp.tag || "";
  const verified = sp.verified === "true";
  const type = sp.type || "";
  const range = sp.range || "all";

  const where: Prisma.ArticleWhereInput = { status: ArticleStatus.PUBLISHED };
  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { subtitle: { contains: q, mode: "insensitive" } },
      { plainText: { contains: q, mode: "insensitive" } },
      { author: { profile: { displayName: { contains: q, mode: "insensitive" } } } },
    ];
  }
  if (category) where.category = { slug: category };
  if (tag) where.tags = { some: { tag: { slug: tag } } };
  if (verified) where.isVerifiedAuthor = true;
  if (["ARTICLE", "PAPER", "UPLOADED_DOC"].includes(type)) {
    where.articleType = type as ArticleType;
  }
  if (range === "week") {
    where.publishedAt = { gte: new Date(Date.now() - 7 * 86400_000) };
  } else if (range === "month") {
    where.publishedAt = { gte: new Date(Date.now() - 30 * 86400_000) };
  }

  const [articles, categories] = await Promise.all([
    prisma.article.findMany({
      where,
      orderBy: [{ publishedAt: "desc" }],
      take: 40,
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
    prisma.category.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-hairline bg-surface p-6 shadow-card">
        <h1 className="font-serif text-3xl font-semibold text-ink">Search the Library</h1>
        <form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Keyword, author, title..."
            className="rounded-2xl border border-hairline bg-canvas px-4 py-2 text-sm text-ink lg:col-span-2"
          />
          <select
            name="category"
            defaultValue={category}
            className="rounded-2xl border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
          >
            <option value="">All subjects</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            name="type"
            defaultValue={type}
            className="rounded-2xl border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
          >
            <option value="">All formats</option>
            <option value="ARTICLE">Essays & Articles</option>
            <option value="PAPER">Research Papers</option>
            <option value="UPLOADED_DOC">Uploaded Documents</option>
          </select>
          <select
            name="range"
            defaultValue={range}
            className="rounded-2xl border border-hairline bg-canvas px-3 py-2 text-sm text-ink"
          >
            <option value="all">Any time</option>
            <option value="week">Past 7 days</option>
            <option value="month">Past 30 days</option>
          </select>
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs text-ink">
              <input
                type="checkbox"
                name="verified"
                value="true"
                defaultChecked={verified}
                className="accent-accent"
              />
              Verified only
            </label>
            <button
              type="submit"
              className="rounded-pill bg-accent px-4 py-2 text-xs font-medium text-white"
            >
              Filter
            </button>
          </div>
        </form>
        {tag && (
          <p className="mt-3 text-xs text-ink-muted">
            Filtering by tag <strong>#{tag}</strong> ·{" "}
            <Link href="/search" className="text-accent underline">
              Clear
            </Link>
          </p>
        )}
      </div>

      {articles.length === 0 ? (
        <div className="rounded-3xl border border-hairline bg-surface p-12 text-center text-sm text-ink-muted">
          No matching publications found. Try broadening your filters.
        </div>
      ) : (
        <div className="columns-1 gap-6 sm:columns-2 lg:columns-3 xl:columns-4">
          {articles.map((a, i) => (
            <ArticlePinCard key={a.id} article={a} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}
