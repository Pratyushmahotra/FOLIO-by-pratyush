"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BadgeCheck, Sparkles, UserPlus } from "lucide-react";
import { ArticlePinCard, type FeedArticleItem } from "@/components/feed/ArticlePinCard";

interface CategoryPill {
  id: string;
  name: string;
  slug: string;
}

interface SuggestedPerson {
  id: string;
  handle: string;
  role: string;
  reason: string;
  profile: {
    displayName: string;
    institution: string;
  } | null;
}

export function DiscoveryFeed({
  initialArticles,
  categories,
  suggestions,
  isSignedIn,
}: {
  initialArticles: FeedArticleItem[];
  categories: CategoryPill[];
  suggestions: SuggestedPerson[];
  isSignedIn: boolean;
}) {
  const [articles, setArticles] = useState<FeedArticleItem[]>(initialArticles);
  const [activeTab, setActiveTab] = useState<"discover" | "following" | "trending" | "quiet">(
    "discover"
  );
  const [activeCategory, setActiveCategory] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [followedIds, setFollowedIds] = useState<Record<string, boolean>>({});

  async function loadFeed(tab: typeof activeTab, catSlug: string) {
    setActiveTab(tab);
    setActiveCategory(catSlug);
    setLoading(true);
    try {
      const params = new URLSearchParams({ feed: tab });
      if (catSlug) params.set("category", catSlug);
      const res = await fetch(`/api/articles?${params.toString()}`);
      const data = await res.json();
      setArticles(data.articles || []);
    } finally {
      setLoading(false);
    }
  }

  async function handleFollow(userId: string) {
    const res = await fetch("/api/follow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "USER", targetId: userId }),
    });
    if (res.ok) {
      const data = await res.json();
      setFollowedIds((prev) => ({ ...prev, [userId]: Boolean(data.following) }));
    }
  }

  return (
    <div className="space-y-8">
      {/* Calm Filter & Feed Switcher */}
      <div className="flex flex-col gap-4 border-b border-hairline pb-5 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["discover", "Explore"],
              ...(isSignedIn ? [["following", "Following"] as const] : []),
              ["trending", "Trending"],
              ["quiet", "Quiet Picks"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => loadFeed(key, activeCategory)}
              className={`rounded-pill px-4 py-1.5 text-sm font-medium transition-colors ${
                activeTab === key
                  ? "bg-ink text-canvas"
                  : "bg-surface text-ink-muted hover:bg-surface-muted hover:text-ink"
              }`}
            >
              {key === "quiet" && <Sparkles className="mr-1.5 inline h-3.5 w-3.5" />}
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => loadFeed(activeTab, "")}
            className={`rounded-pill border px-3 py-1 text-xs font-medium transition-colors ${
              activeCategory === ""
                ? "border-accent bg-accent-soft text-accent-ink"
                : "border-hairline bg-surface text-ink-muted hover:text-ink"
            }`}
          >
            All Subjects
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => loadFeed(activeTab, cat.slug)}
              className={`rounded-pill border px-3 py-1 text-xs font-medium transition-colors ${
                activeCategory === cat.slug
                  ? "border-accent bg-accent-soft text-accent-ink"
                  : "border-hairline bg-surface text-ink-muted hover:text-ink"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Suggested Researchers Strip */}
      {suggestions.length > 0 && (
        <section aria-label="Suggested scholars to follow" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Suggested voices in the library
            </h2>
            <Link href="/search" className="text-xs font-medium text-accent hover:underline">
              Browse directory
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {suggestions.slice(0, 3).map((person) => (
              <div
                key={person.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-hairline bg-surface px-4 py-3 shadow-sm"
              >
                <Link href={`/profile/${person.handle}`} className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-ink">
                      {person.profile?.displayName || `@${person.handle}`}
                    </span>
                    {person.role === "VERIFIED" && (
                      <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-accent" />
                    )}
                  </div>
                  <p className="truncate text-xs text-ink-muted">{person.reason}</p>
                </Link>
                {isSignedIn && (
                  <button
                    type="button"
                    onClick={() => handleFollow(person.id)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-pill px-3 py-1.5 text-xs font-medium transition-colors ${
                      followedIds[person.id]
                        ? "bg-surface-muted text-ink"
                        : "bg-accent-soft text-accent-ink hover:bg-accent hover:text-white"
                    }`}
                  >
                    <UserPlus className="h-3 w-3" />
                    {followedIds[person.id] ? "Following" : "Follow"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Masonry Grid */}
      {loading ? (
        <div className="py-16 text-center text-sm text-ink-muted">Curating reading pins...</div>
      ) : articles.length === 0 ? (
        <div className="rounded-3xl border border-hairline bg-surface px-6 py-14 text-center">
          <p className="font-serif text-xl text-ink">Nothing on this shelf yet.</p>
          <p className="mt-1 text-sm text-ink-muted">
            Try switching to Explore, or publish the first long-form study in this subject.
          </p>
        </div>
      ) : (
        <div className="columns-1 gap-6 sm:columns-2 lg:columns-3 xl:columns-4">
          {articles.map((article, idx) => (
            <ArticlePinCard key={article.id} article={article} index={idx} />
          ))}
        </div>
      )}
    </div>
  );
}
