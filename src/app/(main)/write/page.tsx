"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Image as ImageIcon, Plus, Send, Sparkles, Trash2 } from "lucide-react";
import { TiptapEditor } from "@/components/editor/TiptapEditor";
import { CoverPickerModal, type SelectedCover } from "@/components/cover/CoverPickerModal";
import { CoverRenderer } from "@/components/cover/CoverRenderer";

interface Category {
  id: string;
  name: string;
  slug: string;
}

interface SourceInput {
  title: string;
  url: string;
}

function WritePageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit");

  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [contentHtml, setContentHtml] = useState("");
  const [contentJson, setContentJson] = useState<unknown>(null);
  const [categoryId, setCategoryId] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [sources, setSources] = useState<SourceInput[]>([]);
  const [allowDownload, setAllowDownload] = useState(true);
  const [articleType, setArticleType] = useState<"ARTICLE" | "PAPER">("ARTICLE");
  const [currentStatus, setCurrentStatus] = useState<"DRAFT" | "PUBLISHED">("DRAFT");
  const [coverOpen, setCoverOpen] = useState(false);
  const [cover, setCover] = useState<SelectedCover>({
    kind: "ICON_GRADIENT",
    paletteKey: "sage-linen",
    iconName: "BookOpen",
    aspectRatio: "3/4",
    altText: "Editorial book cover illustration",
  });
  const [autosaveStatus, setAutosaveStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((d) => setCategories(d.categories || []));

    if (editId) {
      fetch(`/api/articles/${encodeURIComponent(editId)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const a = d?.article;
          if (!a) return;
          setTitle(a.title || "");
          setSubtitle(a.subtitle || "");
          setContentHtml(a.contentHtml || "");
          setCategoryId(a.categoryId || "");
          setArticleType(a.articleType === "PAPER" ? "PAPER" : "ARTICLE");
          setAllowDownload(Boolean(a.allowDownload));
          setCurrentStatus(a.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT");
          if (Array.isArray(a.tags)) {
            setTags(a.tags.map((t: { tag: { name: string } }) => t.tag.name));
          }
          if (Array.isArray(a.sources)) {
            setSources(a.sources.map((s: { title: string; url: string }) => ({ title: s.title, url: s.url })));
          }
          if (a.coverVisual) {
            setCover({
              kind: a.coverVisual.kind,
              imageUrl: a.coverVisual.imageUrl,
              iconName: a.coverVisual.iconName,
              paletteKey: a.coverVisual.paletteKey || "sage-linen",
              aspectRatio: a.coverVisual.aspectRatio || "3/4",
              altText: a.coverVisual.altText || "Article cover",
              creditName: a.coverVisual.creditName,
              creditUrl: a.coverVisual.creditUrl,
              license: a.coverVisual.license,
            });
          }
        });
      return;
    }

    const draft = localStorage.getItem("folio_write_draft");
    if (draft) {
      try {
        const parsed = JSON.parse(draft);
        if (parsed.title) setTitle(parsed.title);
        if (parsed.subtitle) setSubtitle(parsed.subtitle);
        if (parsed.contentHtml) setContentHtml(parsed.contentHtml);
      } catch {
        // ignore invalid local draft
      }
    }
  }, [editId]);

  useEffect(() => {
    if (editId || (!title && !contentHtml)) return;
    const timer = setTimeout(() => {
      localStorage.setItem(
        "folio_write_draft",
        JSON.stringify({ title, subtitle, contentHtml })
      );
      setAutosaveStatus("Draft autosaved locally");
    }, 800);
    return () => clearTimeout(timer);
  }, [editId, title, subtitle, contentHtml]);

  async function suggestTags() {
    const res = await fetch("/api/media/covers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, text: contentHtml }),
    });
    const data = await res.json();
    if (Array.isArray(data.suggestedTags)) {
      setTags((prev) => Array.from(new Set([...prev, ...data.suggestedTags])).slice(0, 8));
    }
  }

  function addTag(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const val = tagInput.trim().replace(/^#/, "");
      if (val && !tags.includes(val) && tags.length < 8) {
        setTags([...tags, val]);
      }
      setTagInput("");
    }
  }

  async function submitArticle(status: "DRAFT" | "PUBLISHED") {
    setError(null);
    if (title.trim().length < 3) {
      setError("Please add a title of at least 3 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const endpoint = editId ? `/api/articles/${encodeURIComponent(editId)}` : "/api/articles";
      const method = editId ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          subtitle: subtitle.trim(),
          contentHtml,
          contentJson,
          categoryId: categoryId || null,
          tags,
          status,
          articleType,
          allowDownload,
          sources: sources.filter((s) => s.title.trim() && s.url.trim()),
          cover,
        }),
      });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save publication.");
        return;
      }
      if (!editId) localStorage.removeItem("folio_write_draft");
      router.push(`/articles/${data.article.slug}`);
      router.refresh();
    } catch {
      setError("Network error while saving.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!editId || !window.confirm("Permanently delete this publication?")) return;
    const res = await fetch(`/api/articles/${encodeURIComponent(editId)}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-ink">
            {editId ? "Edit Monograph" : "Write a Monograph"}
          </h1>
          <p className="text-xs text-ink-muted">
            {autosaveStatus || "Quiet, distraction-free editor with verified source citations."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {editId && (
            <button
              type="button"
              onClick={handleDelete}
              className="rounded-pill border border-bronze/40 px-3.5 py-2 text-xs font-medium text-bronze hover:bg-bronze-soft"
            >
              Delete
            </button>
          )}
          <button
            type="button"
            disabled={submitting}
            onClick={() => submitArticle("DRAFT")}
            className="rounded-pill border border-hairline bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-surface-muted disabled:opacity-50"
          >
            {editId && currentStatus === "PUBLISHED" ? "Unpublish to draft" : "Save draft"}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => submitArticle("PUBLISHED")}
            className="inline-flex items-center gap-1.5 rounded-pill bg-accent px-5 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {submitting ? "Saving..." : editId && currentStatus === "PUBLISHED" ? "Update" : "Publish"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-bronze/30 bg-bronze-soft px-4 py-3 text-sm text-bronze">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title of your article or research note..."
            className="w-full rounded-2xl border border-hairline bg-surface px-5 py-3.5 font-serif text-2xl font-semibold text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
          <input
            type="text"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Optional subtitle or thesis statement..."
            className="w-full rounded-2xl border border-hairline bg-surface px-5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />

          <TiptapEditor
            initialHtml={contentHtml}
            onChange={(html, json) => {
              setContentHtml(html);
              setContentJson(json);
            }}
          />

          <div className="rounded-3xl border border-hairline bg-surface p-5 shadow-card">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif text-lg font-semibold text-ink">External Sources</h2>
                <p className="text-xs text-ink-muted">
                  Add primary literature, datasets, or Folio citations rendered as formatted references.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSources([...sources, { title: "", url: "" }])}
                className="inline-flex items-center gap-1 rounded-pill border border-hairline px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
              >
                <Plus className="h-3.5 w-3.5" />
                Add source
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {sources.map((src, idx) => (
                <div key={idx} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                  <input
                    type="text"
                    placeholder="Source title (e.g. Nature 2024)"
                    value={src.title}
                    onChange={(e) => {
                      const next = [...sources];
                      next[idx] = { ...next[idx], title: e.target.value };
                      setSources(next);
                    }}
                    className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink sm:w-2/5"
                  />
                  <input
                    type="url"
                    placeholder="https://doi.org/..."
                    value={src.url}
                    onChange={(e) => {
                      const next = [...sources];
                      next[idx] = { ...next[idx], url: e.target.value };
                      setSources(next);
                    }}
                    className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink sm:flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => setSources(sources.filter((_, i) => i !== idx))}
                    aria-label="Remove source"
                    className="rounded-lg p-2 text-ink-muted hover:text-bronze"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-3xl border border-hairline bg-surface p-5 shadow-card">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">Cover Pin</span>
              <button
                type="button"
                onClick={() => setCoverOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Customize
              </button>
            </div>
            <div
              onClick={() => setCoverOpen(true)}
              className="cursor-pointer overflow-hidden rounded-2xl border border-hairline"
            >
              <CoverRenderer cover={cover} title={title || "Preview Cover"} showCredit />
            </div>
          </div>

          <div className="space-y-4 rounded-3xl border border-hairline bg-surface p-5 shadow-card">
            <div>
              <label htmlFor="articleType" className="mb-1 block text-xs font-medium text-ink">
                Format
              </label>
              <select
                id="articleType"
                value={articleType}
                onChange={(e) => setArticleType(e.target.value as "ARTICLE" | "PAPER")}
                className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
              >
                <option value="ARTICLE">Long-form Article / Essay</option>
                <option value="PAPER">Research Paper</option>
              </select>
            </div>

            <div>
              <label htmlFor="categoryId" className="mb-1 block text-xs font-medium text-ink">
                Subject category
              </label>
              <select
                id="categoryId"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
              >
                <option value="">General Library</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="tags-input" className="text-xs font-medium text-ink">
                  Tags
                </label>
                <button
                  type="button"
                  onClick={suggestTags}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
                >
                  <Sparkles className="h-3 w-3" />
                  AI suggest
                </button>
              </div>
              <input
                id="tags-input"
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={addTag}
                placeholder="Press Enter to add tag"
                className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded-pill bg-surface-muted px-2.5 py-0.5 text-[11px] text-ink"
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() => setTags(tags.filter((x) => x !== t))}
                      aria-label={`Remove ${t}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <label className="flex items-start gap-2.5 pt-1 text-xs text-ink-muted">
              <input
                type="checkbox"
                checked={allowDownload}
                onChange={(e) => setAllowDownload(e.target.checked)}
                className="mt-0.5 rounded border-hairline accent-accent"
              />
              <span>Allow watermarked personal-study PDF download</span>
            </label>
          </div>
        </div>
      </div>

      <CoverPickerModal
        open={coverOpen}
        onClose={() => setCoverOpen(false)}
        title={title}
        bodyText={contentHtml}
        value={cover}
        onChange={setCover}
      />
    </div>
  );
}

export default function WritePage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-ink-muted">Loading editor...</div>}>
      <WritePageInner />
    </Suspense>
  );
}
