"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Bookmark, BadgeCheck, Clock, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { CoverRenderer, type CoverVisualData } from "@/components/cover/CoverRenderer";
import { SaveToBoardModal } from "@/components/boards/SaveToBoardModal";

export interface FeedArticleItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  readingTimeMin: number;
  isVerifiedAuthor: boolean;
  articleType: string;
  author: {
    id: string;
    handle: string;
    role: string;
    profile: {
      displayName: string;
      institution: string;
      avatarUrl: string | null;
    } | null;
  };
  category: { id: string; name: string; slug: string } | null;
  coverVisual: CoverVisualData | null;
  aiSummary: { gist: string } | null;
}

export function ArticlePinCard({
  article,
  index = 0,
}: {
  article: FeedArticleItem;
  index?: number;
}) {
  const [boardOpen, setBoardOpen] = useState(false);

  return (
    <>
      <motion.article
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: Math.min(index * 0.03, 0.24) }}
        className="group mb-6 break-inside-avoid overflow-hidden rounded-card border border-hairline bg-surface shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card-hover"
      >
        <div className="relative">
          <Link href={`/articles/${article.slug}`} className="block focus:outline-none">
            <CoverRenderer
              cover={article.coverVisual}
              title={article.title}
              categoryName={article.category?.name}
            />
          </Link>

          <button
            type="button"
            onClick={() => setBoardOpen(true)}
            aria-label={`Save ${article.title} to a board`}
            className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-pill bg-canvas/90 px-3 py-1.5 text-xs font-medium text-ink opacity-90 shadow-sm backdrop-blur-sm transition-opacity hover:bg-surface group-hover:opacity-100 sm:opacity-0 sm:focus:opacity-100"
          >
            <Bookmark className="h-3.5 w-3.5 text-accent" />
            Save
          </button>
        </div>

        <div className="space-y-2.5 p-4">
          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
            {article.category ? (
              <Link
                href={`/subjects/${article.category.slug}`}
                className="rounded-pill bg-surface-muted px-2.5 py-0.5 font-medium text-ink transition-colors hover:bg-accent-soft hover:text-accent-ink"
              >
                {article.category.name}
              </Link>
            ) : (
              <span className="rounded-pill bg-surface-muted px-2.5 py-0.5 font-medium text-ink">
                {article.articleType === "PAPER" ? "Paper" : "Essay"}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {article.readingTimeMin} min
            </span>
          </div>

          <Link href={`/articles/${article.slug}`} className="block">
            <h2 className="font-serif text-lg font-semibold leading-snug text-ink transition-colors group-hover:text-accent">
              {article.title}
            </h2>
          </Link>

          {article.aiSummary?.gist && (
            <p className="line-clamp-3 text-xs leading-relaxed text-ink-muted">
              <Sparkles className="mr-1 inline h-3 w-3 text-accent" aria-hidden="true" />
              {article.aiSummary.gist}
            </p>
          )}

          <div className="flex items-center justify-between border-t border-hairline/70 pt-2.5">
            <Link
              href={`/profile/${article.author.handle}`}
              className="flex min-w-0 items-center gap-2 text-xs text-ink-muted hover:text-ink"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[10px] font-semibold text-accent-ink">
                {(article.author.profile?.displayName || article.author.handle)
                  .slice(0, 2)
                  .toUpperCase()}
              </span>
              <span className="truncate font-medium text-ink">
                {article.author.profile?.displayName || `@${article.author.handle}`}
              </span>
              {article.isVerifiedAuthor && (
                <BadgeCheck
                  className="h-3.5 w-3.5 shrink-0 text-accent"
                  aria-label="Verified author"
                />
              )}
            </Link>
          </div>
        </div>
      </motion.article>

      <SaveToBoardModal
        open={boardOpen}
        onClose={() => setBoardOpen(false)}
        articleId={article.id}
        articleTitle={article.title}
      />
    </>
  );
}
