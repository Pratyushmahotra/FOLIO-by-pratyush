"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileText, FileUp, Loader2, ShieldCheck } from "lucide-react";

interface Category {
  id: string;
  name: string;
}

export default function UploadDocumentPage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [allowDownload, setAllowDownload] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [jobState, setJobState] = useState<{
    documentId: string;
    articleSlug: string;
    status: string;
    errorMessage?: string | null;
  } | null>(null);

  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((d) => setCategories(d.categories || []));
  }, []);

  useEffect(() => {
    if (!jobState || jobState.status === "COMPLETED" || jobState.status === "FAILED") return;
    const interval = setInterval(async () => {
      const res = await fetch(`/api/documents/${jobState.documentId}/status`);
      if (!res.ok) return;
      const data = await res.json();
      setJobState((prev) =>
        prev
          ? {
              ...prev,
              status: data.conversionStatus,
              errorMessage: data.errorMessage,
            }
          : null
      );
    }, 1000);
    return () => clearInterval(interval);
  }, [jobState]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", title.trim() || file.name.replace(/\.[^.]+$/, ""));
      fd.append("subtitle", subtitle.trim());
      if (categoryId) fd.append("categoryId", categoryId);
      fd.append("allowDownload", String(allowDownload));
      fd.append("publishNow", "true");

      const res = await fetch("/api/documents/upload", { method: "POST", body: fd });
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Upload failed.");
        return;
      }
      setJobState({
        documentId: data.documentId,
        articleSlug: data.articleSlug,
        status: data.status,
      });
    } catch {
      setError("Network error while uploading document.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-ink">Upload Research Document</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Upload PDF, DOCX, DOC, ODT, TXT, RTF, PPTX, MD, HTML, or EPUB. Our pipeline scans,
          converts, sanitizes, and summarizes your work into a calm reading edition.
        </p>
      </div>

      {error && (
        <div className="rounded-2xl border border-bronze/30 bg-bronze-soft px-4 py-3 text-sm text-bronze">
          {error}
        </div>
      )}

      {jobState ? (
        <div className="space-y-4 rounded-3xl border border-hairline bg-surface p-8 text-center shadow-card">
          {jobState.status === "COMPLETED" ? (
            <>
              <CheckCircle2 className="mx-auto h-10 w-10 text-accent" />
              <h2 className="font-serif text-2xl font-semibold text-ink">
                Conversion complete
              </h2>
              <p className="text-sm text-ink-muted">
                Your document has been converted, sanitized, and summarized for the library.
              </p>
              <Link
                href={`/articles/${jobState.articleSlug}`}
                className="inline-block rounded-pill bg-accent px-6 py-2.5 text-sm font-medium text-white hover:opacity-90"
              >
                Open reading edition
              </Link>
            </>
          ) : jobState.status === "FAILED" ? (
            <>
              <h2 className="font-serif text-xl font-semibold text-bronze">Conversion failed</h2>
              <p className="text-sm text-ink-muted">{jobState.errorMessage}</p>
            </>
          ) : (
            <>
              <Loader2 className="mx-auto h-9 w-9 animate-spin text-accent" />
              <h2 className="font-serif text-xl font-semibold text-ink">
                Converting document ({jobState.status})...
              </h2>
              <p className="text-xs text-ink-muted">
                Extracting structured text, sanitizing HTML, and generating AI summary.
              </p>
            </>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-3xl border border-hairline bg-surface p-6 shadow-card sm:p-8"
        >
          <div className="rounded-2xl border border-dashed border-hairline bg-canvas p-6 text-center">
            <FileUp className="mx-auto h-8 w-8 text-accent" />
            <p className="mt-2 text-sm font-medium text-ink">
              {file ? file.name : "Choose a manuscript or paper (up to 25 MB)"}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Supported: PDF, DOCX, DOC, ODT, TXT, RTF, PPTX, MD, HTML, EPUB
            </p>
            <label className="mt-4 inline-block cursor-pointer rounded-pill border border-hairline bg-surface px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted">
              Select file
              <input
                type="file"
                required
                accept=".pdf,.docx,.doc,.odt,.txt,.rtf,.pptx,.md,.html,.htm,.epub"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setFile(f);
                  if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, ""));
                }}
                className="sr-only"
              />
            </label>
          </div>

          <div>
            <label htmlFor="doc-title" className="mb-1 block text-sm font-medium text-ink">
              Title
            </label>
            <input
              id="doc-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Paper title"
              className="w-full rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="doc-sub" className="mb-1 block text-sm font-medium text-ink">
              Abstract / Subtitle
            </label>
            <input
              id="doc-sub"
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Brief thesis or context"
              className="w-full rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="doc-cat" className="mb-1 block text-sm font-medium text-ink">
              Subject
            </label>
            <select
              id="doc-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink"
            >
              <option value="">General Library</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-ink-muted">
            <input
              type="checkbox"
              checked={allowDownload}
              onChange={(e) => setAllowDownload(e.target.checked)}
              className="mt-0.5 accent-accent"
            />
            <span>
              Enable protected, per-user watermarked PDF downloads for personal study
            </span>
          </label>

          <div className="flex items-center justify-between border-t border-hairline pt-4 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-4 w-4 text-accent" />
              Original file archived safely · HTML sanitized
            </span>
            <button
              type="submit"
              disabled={uploading || !file}
              className="inline-flex items-center gap-2 rounded-pill bg-accent px-5 py-2.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              <FileText className="h-4 w-4" />
              {uploading ? "Uploading..." : "Upload & convert"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
