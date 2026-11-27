"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  BadgeCheck,
  Bookmark,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  Flag,
  MessageSquare,
  Moon,
  Send,
  Sparkles,
  Sun,
  BookOpenText,
  Users,
} from "lucide-react";
import { CoverRenderer, type CoverVisualData } from "@/components/cover/CoverRenderer";
import { SaveToBoardModal } from "@/components/boards/SaveToBoardModal";
import { formatRelativeDate } from "@/lib/utils";

interface ReaderArticle {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  contentHtml: string;
  readingTimeMin: number;
  isVerifiedAuthor: boolean;
  allowDownload: boolean;
  publishedAt: string | null;
  author: {
    id: string;
    handle: string;
    role: string;
    profile: {
      displayName: string;
      profession: string;
      institution: string;
      pointsTotal: number;
    } | null;
  };
  category: { id: string; name: string; slug: string } | null;
  coverVisual: CoverVisualData | null;
  aiSummary: {
    gist: string;
    provider: string;
    modelName: string;
  } | null;
  tags: Array<{ tag: { id: string; name: string; slug: string } }>;
  sources: Array<{ id: string; title: string; url: string; domain: string; validated: boolean }>;
  _count: { endorsements: number; comments: number };
}

interface CommentItem {
  id: string;
  body: string;
  createdAt: string;
  author: {
    handle: string;
    role: string;
    profile: { displayName: string } | null;
  };
}

interface RelatedItem {
  id: string;
  slug: string;
  title: string;
  readingTimeMin: number;
  coverVisual: CoverVisualData | null;
}

export function ArticleReaderClient({
  article,
  initialComments,
  relatedArticles,
  viewer,
  initialFollowing,
  initialEndorsed,
}: {
  article: ReaderArticle;
  initialComments: CommentItem[];
  relatedArticles: RelatedItem[];
  viewer: {
    id: string;
    handle: string;
    role: string;
    termsAcceptedAt: string | null;
  } | null;
  initialFollowing: boolean;
  initialEndorsed: boolean;
}) {
  const router = useRouter();
  const [theme, setTheme] = useState<"light" | "sepia" | "dark">("light");
  const [boardOpen, setBoardOpen] = useState(false);
  const [following, setFollowing] = useState(initialFollowing);
  const [endorsed, setEndorsed] = useState(initialEndorsed);
  const [endorseCount, setEndorseCount] = useState(article._count.endorsements);
  const [comments, setComments] = useState<CommentItem[]>(initialComments);
  const [commentBody, setCommentBody] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Ask AI Drawer
  const [askOpen, setAskOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [qaList, setQaList] = useState<Array<{ q: string; a: string; model: string }>>([]);
  const [asking, setAsking] = useState(false);

  // Download modal
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(Boolean(viewer?.termsAcceptedAt));
  const [downloading, setDownloading] = useState(false);

  const themeClass =
    theme === "sepia" ? "theme-sepia" : theme === "dark" ? "theme-dark" : "";

  async function handleFollowAuthor() {
    if (!viewer) {
      router.push("/login");
      return;
    }
    const res = await fetch("/api/follow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "USER", targetId: article.author.id }),
    });
    const d = await res.json();
    if (res.ok) setFollowing(Boolean(d.following));
  }

  async function handleEndorse() {
    if (!viewer) {
      router.push("/login");
      return;
    }
    const res = await fetch(`/api/articles/${article.id}/endorse`, { method: "POST" });
    const d = await res.json();
    if (!res.ok) {
      setStatusMsg(d.error || "Unable to endorse.");
      return;
    }
    setEndorsed(true);
    setEndorseCount((c) => c + 1);
    setStatusMsg("Peer endorsement recorded.");
  }

  async function handleComment(e: React.FormEvent) {
    e.preventDefault();
    if (!viewer) {
      router.push("/login");
      return;
    }
    if (!commentBody.trim()) return;
    const res = await fetch(`/api/articles/${article.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: commentBody.trim() }),
    });
    const d = await res.json();
    if (res.ok && d.comment) {
      setComments((prev) => [...prev, d.comment]);
      setCommentBody("");
    }
  }

  async function handleAskPaper(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    const q = question.trim();
    setAsking(true);
    try {
      const res = await fetch(`/api/articles/${article.id}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const d = await res.json();
      if (res.ok) {
        setQaList((prev) => [
          ...prev,
          { q, a: d.answer, model: `${d.provider}/${d.modelName}` },
        ]);
        setQuestion("");
      } else {
        setStatusMsg(d.error || "AI assistant unavailable.");
      }
    } finally {
      setAsking(false);
    }
  }

  async function handleDownload() {
    if (!viewer) {
      router.push("/login");
      return;
    }
    setDownloading(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/articles/${article.id}/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acceptTerms: termsAccepted }),
      });
      const d = await res.json();
      if (!res.ok) {
        setStatusMsg(d.error || "Download unavailable.");
        return;
      }
      window.location.href = d.downloadUrl;
      setDownloadOpen(false);
    } finally {
      setDownloading(false);
    }
  }

  async function handleStartReadingCircle() {
    if (!viewer) {
      router.push("/login");
      return;
    }
    const res = await fetch("/api/chat/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "TOPIC_CIRCLE",
        title: `Reading Circle: ${article.title.slice(0, 60)}`,
        articleId: article.id,
      }),
    });
    if (res.ok) {
      router.push("/chat");
    }
  }

  async function handleReport() {
    if (!viewer) {
      router.push("/login");
      return;
    }
    const reason = window.prompt("Reason for reporting this publication (e.g. plagiarism, spam):");
    if (!reason) return;
    await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetType: "ARTICLE",
        targetId: article.id,
        reason,
      }),
    });
    setStatusMsg("Report submitted to moderators. Thank you.");
  }

  return (
    <div className={`${themeClass} -mx-4 rounded-3xl bg-canvas px-4 py-6 text-ink transition-colors sm:-mx-6 sm:px-8 lg:-mx-8`}>
      {/* Distraction-free Reading Controls */}
      <div className="mx-auto mb-6 flex max-w-3xl flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
        <div className="flex items-center gap-2 text-xs text-ink-muted">
          {article.category && (
            <Link
              href={`/subjects/${article.category.slug}`}
              className="rounded-pill bg-surface-muted px-3 py-1 font-medium text-ink hover:text-accent"
            >
              {article.category.name}
            </Link>
          )}
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" />
            {article.readingTimeMin} min read
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTheme("light")}
            title="Light paper mode"
            className={`rounded-full p-2 text-xs ${theme === "light" ? "bg-surface-muted text-ink" : "text-ink-muted"}`}
          >
            <Sun className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setTheme("sepia")}
            title="Sepia library mode"
            className={`rounded-full p-2 text-xs ${theme === "sepia" ? "bg-surface-muted text-ink" : "text-ink-muted"}`}
          >
            <BookOpenText className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setTheme("dark")}
            title="Quiet night mode"
            className={`rounded-full p-2 text-xs ${theme === "dark" ? "bg-surface-muted text-ink" : "text-ink-muted"}`}
          >
            <Moon className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAskOpen((v) => !v)}
            className="ml-2 inline-flex items-center gap-1.5 rounded-pill bg-accent-soft px-3.5 py-1.5 text-xs font-medium text-accent-ink hover:opacity-90"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Ask about this paper
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="mx-auto mb-6 max-w-3xl rounded-2xl border border-accent/25 bg-accent-soft px-4 py-2.5 text-xs text-accent-ink">
          {statusMsg}
        </div>
      )}

      <article className="mx-auto max-w-3xl space-y-8">
        {/* Header & Large Cover */}
        <header className="space-y-5">
          <h1 className="font-serif text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-5xl">
            {article.title}
          </h1>
          {article.subtitle && (
            <p className="text-lg leading-relaxed text-ink-muted">{article.subtitle}</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-y border-hairline py-4">
            <div className="flex items-center gap-3">
              <Link
                href={`/profile/${article.author.handle}`}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-ink"
              >
                {(article.author.profile?.displayName || article.author.handle)
                  .slice(0, 2)
                  .toUpperCase()}
              </Link>
              <div>
                <div className="flex items-center gap-1.5">
                  <Link
                    href={`/profile/${article.author.handle}`}
                    className="text-sm font-semibold text-ink hover:underline"
                  >
                    {article.author.profile?.displayName || `@${article.author.handle}`}
                  </Link>
                  {article.isVerifiedAuthor && (
                    <BadgeCheck className="h-4 w-4 text-accent" aria-label="Verified researcher" />
                  )}
                </div>
                <p className="text-xs text-ink-muted">
                  {[article.author.profile?.profession, article.author.profile?.institution]
                    .filter(Boolean)
                    .join(" · ") || `@${article.author.handle}`}
                  {article.publishedAt ? ` · ${formatRelativeDate(article.publishedAt)}` : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {viewer?.id === article.author.id && (
                <Link
                  href={`/write?edit=${encodeURIComponent(article.id)}`}
                  className="inline-flex items-center gap-1 rounded-pill border border-hairline bg-surface px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
                >
                  <Edit3 className="h-3.5 w-3.5 text-accent" />
                  Edit
                </Link>
              )}
              {viewer?.id !== article.author.id && (
                <button
                  type="button"
                  onClick={handleFollowAuthor}
                  className={`rounded-pill px-4 py-1.5 text-xs font-medium transition-colors ${
                    following
                      ? "border border-hairline bg-surface text-ink"
                      : "bg-accent text-white hover:opacity-90"
                  }`}
                >
                  {following ? "Following" : "Follow"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setBoardOpen(true)}
                className="inline-flex items-center gap-1 rounded-pill border border-hairline bg-surface px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                <Bookmark className="h-3.5 w-3.5 text-accent" />
                Save
              </button>
              {article.allowDownload && (
                <button
                  type="button"
                  onClick={() => setDownloadOpen(true)}
                  className="inline-flex items-center gap-1 rounded-pill border border-hairline bg-surface px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
                >
                  <Download className="h-3.5 w-3.5 text-accent" />
                  Study PDF
                </button>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-3xl border border-hairline shadow-card">
            <CoverRenderer
              cover={article.coverVisual}
              title={article.title}
              categoryName={article.category?.name}
              className="max-h-[460px] !aspect-[16/9]"
              showCredit
              priority
            />
          </div>
        </header>

        {/* AI Gist Box */}
        {article.aiSummary?.gist && (
          <aside className="rounded-3xl border border-accent/20 bg-surface p-5 shadow-sm">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-accent">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                AI Summary (Gist)
              </span>
              <span className="font-normal normal-case text-ink-muted">
                Generated by {article.aiSummary.provider}
              </span>
            </div>
            <p className="text-sm leading-relaxed text-ink">{article.aiSummary.gist}</p>
          </aside>
        )}

        {/* Collapsible Ask About This Paper Drawer */}
        {askOpen && (
          <section className="space-y-3 rounded-3xl border border-accent/25 bg-surface p-5 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold text-ink">
                Ask about this paper
              </h2>
              <span className="rounded-pill bg-accent-soft px-2.5 py-0.5 text-[11px] text-accent-ink">
                AI-labeled answers
              </span>
            </div>
            <div className="max-h-64 space-y-3 overflow-y-auto">
              {qaList.map((item, i) => (
                <div key={i} className="space-y-1.5 rounded-2xl bg-canvas p-3.5 text-xs">
                  <p className="font-semibold text-ink">Q: {item.q}</p>
                  <p className="whitespace-pre-line leading-relaxed text-ink-muted">{item.a}</p>
                  <p className="text-[10px] text-ink-muted">AI response · {item.model}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handleAskPaper} className="flex gap-2">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about methods, findings, or assumptions..."
                className="flex-1 rounded-pill border border-hairline bg-canvas px-4 py-2 text-xs text-ink focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                disabled={asking}
                className="inline-flex items-center gap-1 rounded-pill bg-accent px-4 py-2 text-xs font-medium text-white disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {asking ? "Thinking..." : "Ask"}
              </button>
            </form>
          </section>
        )}

        {/* Distraction-free Serif Body */}
        <div
          className="folio-prose max-w-[68ch]"
          dangerouslySetInnerHTML={{ __html: article.contentHtml }}
        />

        {/* Tags */}
        {article.tags.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2">
            {article.tags.map(({ tag }) => (
              <Link
                key={tag.id}
                href={`/search?tag=${encodeURIComponent(tag.slug)}`}
                className="rounded-pill border border-hairline bg-surface px-3 py-1 text-xs text-ink-muted hover:text-ink"
              >
                #{tag.name}
              </Link>
            ))}
          </div>
        )}

        {/* External Sources */}
        {article.sources.length > 0 && (
          <section className="rounded-3xl border border-hairline bg-surface p-6">
            <h2 className="font-serif text-xl font-semibold text-ink">
              External Sources & References
            </h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
              {article.sources.map((src) => (
                <li key={src.id} className="text-ink-muted">
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                  >
                    {src.title}
                    <ExternalLink className="h-3 w-3" />
                  </a>{" "}
                  <span className="text-xs">
                    ({src.domain}
                    {src.validated ? " · verified URL" : ""})
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Endorse, Reading Circle, Report */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-hairline py-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleEndorse}
              disabled={endorsed}
              className="inline-flex items-center gap-1.5 rounded-pill border border-hairline bg-surface px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-60"
            >
              <Award className="h-4 w-4 text-bronze" />
              {endorsed ? "Endorsed" : "Peer Endorse"} ({endorseCount})
            </button>
            <button
              type="button"
              onClick={handleStartReadingCircle}
              className="inline-flex items-center gap-1.5 rounded-pill border border-hairline bg-surface px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              <Users className="h-4 w-4 text-accent" />
              Start reading circle
            </button>
          </div>
          <button
            type="button"
            onClick={handleReport}
            className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-bronze"
          >
            <Flag className="h-3.5 w-3.5" />
            Report
          </button>
        </div>

        {/* Comments */}
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-ink">
            <MessageSquare className="h-5 w-5 text-accent" />
            Scholarly Notes ({comments.length})
          </h2>

          <form onSubmit={handleComment} className="space-y-2.5">
            <textarea
              rows={3}
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder={
                viewer
                  ? "Share a thoughtful note, question, or citation..."
                  : "Sign in to join the discussion..."
              }
              className="w-full rounded-2xl border border-hairline bg-surface px-4 py-3 text-sm text-ink focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-pill bg-accent px-5 py-2 text-xs font-medium text-white hover:opacity-90"
            >
              Post note
            </button>
          </form>

          <div className="space-y-3">
            {comments.map((c) => (
              <div key={c.id} className="rounded-2xl border border-hairline bg-surface p-4">
                <div className="flex items-center justify-between text-xs text-ink-muted">
                  <Link
                    href={`/profile/${c.author.handle}`}
                    className="font-semibold text-ink hover:underline"
                  >
                    {c.author.profile?.displayName || `@${c.author.handle}`}
                  </Link>
                  <span>{formatRelativeDate(c.createdAt)}</span>
                </div>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">
                  {c.body}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Related Reading */}
        {relatedArticles.length > 0 && (
          <section className="space-y-4 border-t border-hairline pt-6">
            <h2 className="font-serif text-2xl font-semibold text-ink">Related Reading</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {relatedArticles.map((rel) => (
                <Link
                  key={rel.id}
                  href={`/articles/${rel.slug}`}
                  className="group overflow-hidden rounded-2xl border border-hairline bg-surface shadow-sm transition-shadow hover:shadow-card"
                >
                  <CoverRenderer
                    cover={rel.coverVisual}
                    title={rel.title}
                    className="!aspect-[4/3]"
                  />
                  <div className="p-3">
                    <p className="line-clamp-2 font-serif text-sm font-semibold text-ink group-hover:text-accent">
                      {rel.title}
                    </p>
                    <p className="mt-1 text-[11px] text-ink-muted">{rel.readingTimeMin} min</p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </article>

      <SaveToBoardModal
        open={boardOpen}
        onClose={() => setBoardOpen(false)}
        articleId={article.id}
        articleTitle={article.title}
      />

      {/* Protected Download Terms Modal */}
      {downloadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Download research paper"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-hairline bg-surface p-6 shadow-card-hover">
            <h2 className="font-serif text-2xl font-semibold text-ink">
              Personal Study Download
            </h2>
            <p className="rounded-2xl bg-bronze-soft px-4 py-3 text-xs leading-relaxed text-bronze">
              For personal study only. Redistribution or re-uploading elsewhere is prohibited. Your
              downloaded PDF includes a personal watermark tied to your account.
            </p>
            <label className="flex items-start gap-2.5 text-xs text-ink">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-0.5 accent-accent"
              />
              <span>
                I understand and agree to use this copy strictly for personal study and research.
              </span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDownloadOpen(false)}
                className="rounded-pill border border-hairline px-4 py-2 text-xs font-medium text-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!termsAccepted || downloading}
                onClick={handleDownload}
                className="rounded-pill bg-accent px-5 py-2 text-xs font-medium text-white disabled:opacity-50"
              >
                {downloading ? "Preparing PDF..." : "Download watermarked PDF"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
