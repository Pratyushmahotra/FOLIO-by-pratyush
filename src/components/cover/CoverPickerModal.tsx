"use client";

import React, { useState } from "react";
import { Image as ImageIcon, Search, Sparkles, Upload, X } from "lucide-react";
import {
  ASPECT_RATIO_OPTIONS,
  COVER_ICON_OPTIONS,
  COVER_PALETTES,
  type StockPhotoResult,
} from "@/lib/media/covers";
import { CoverRenderer, type CoverVisualData } from "@/components/cover/CoverRenderer";

export interface SelectedCover extends CoverVisualData {
  kind: "UPLOAD" | "UNSPLASH" | "PEXELS" | "ICON_GRADIENT" | "TYPOGRAPHIC";
}

export function CoverPickerModal({
  open,
  onClose,
  title,
  bodyText,
  value,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  bodyText: string;
  value: SelectedCover;
  onChange: (cover: SelectedCover) => void;
}) {
  const [tab, setTab] = useState<"SUGGEST" | "PHOTOS" | "ICON" | "UPLOAD">("SUGGEST");
  const [query, setQuery] = useState(title || "library science");
  const [photos, setPhotos] = useState<StockPhotoResult[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSearchPhotos(e?: React.FormEvent) {
    e?.preventDefault();
    setLoadingPhotos(true);
    setError(null);
    try {
      const res = await fetch(`/api/media/covers?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      setPhotos(data.photos || []);
    } catch {
      setError("Could not search free-licence photos.");
    } finally {
      setLoadingPhotos(false);
    }
  }

  async function handleAiSuggest() {
    setLoadingPhotos(true);
    setError(null);
    try {
      const res = await fetch("/api/media/covers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title || "Untitled Study", text: bodyText }),
      });
      const data = await res.json();
      if (data.photos) setPhotos(data.photos);
      if (data.autoCover) {
        onChange({
          ...value,
          kind: data.autoCover.kind,
          paletteKey: data.autoCover.paletteKey,
          iconName: data.autoCover.iconName,
          aspectRatio: data.autoCover.aspectRatio,
          altText: data.autoCover.altText,
          imageUrl: null,
          creditName: null,
          creditUrl: null,
          license: null,
        });
      }
    } catch {
      setError("AI suggestion unavailable; choose an icon or photo manually.");
    } finally {
      setLoadingPhotos(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("scope", "cover");
      const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Cover upload failed.");
        return;
      }
      onChange({
        ...value,
        kind: "UPLOAD",
        imageUrl: data.url,
        altText: value.altText || `Uploaded cover image for ${title || "article"}`,
        creditName: null,
        creditUrl: null,
        license: "Author upload",
      });
    } catch {
      setError("Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Choose article cover visual"
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-hairline bg-surface p-6 shadow-card-hover">
        <div className="flex items-center justify-between border-b border-hairline pb-4">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-ink">Cover Visual Studio</h2>
            <p className="text-xs text-ink-muted">
              Every publication is a curated pin with accessible alt text and clear attribution.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cover picker"
            className="rounded-full p-2 text-ink-muted hover:bg-surface-muted hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 grid gap-6 md:grid-cols-5">
          {/* Live Preview */}
          <div className="space-y-3 md:col-span-2">
            <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">Preview</p>
            <div className="overflow-hidden rounded-2xl border border-hairline shadow-card">
              <CoverRenderer cover={value} title={title || "Your Article Title"} showCredit />
            </div>

            <div>
              <label htmlFor="cover-alt" className="mb-1 block text-xs font-medium text-ink">
                Alt text <span className="text-bronze">(required)</span>
              </label>
              <input
                id="cover-alt"
                type="text"
                required
                value={value.altText}
                onChange={(e) => onChange({ ...value, altText: e.target.value })}
                placeholder="Describe this cover visual for screen readers"
                className="w-full rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
              />
            </div>

            <div>
              <span className="mb-1 block text-xs font-medium text-ink">Card proportion</span>
              <div className="grid grid-cols-4 gap-1.5">
                {ASPECT_RATIO_OPTIONS.map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => onChange({ ...value, aspectRatio: ar })}
                    className={`rounded-lg border py-1 text-xs font-medium ${
                      value.aspectRatio === ar
                        ? "border-accent bg-accent-soft text-accent-ink"
                        : "border-hairline bg-canvas text-ink-muted"
                    }`}
                  >
                    {ar}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="space-y-4 md:col-span-3">
            <div className="flex flex-wrap gap-1.5 rounded-2xl bg-surface-muted p-1">
              {(
                [
                  ["SUGGEST", "AI Suggest", Sparkles],
                  ["PHOTOS", "Free Photos", ImageIcon],
                  ["ICON", "Icon & Palette", Sparkles],
                  ["UPLOAD", "Upload", Upload],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                    tab === key ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {error && (
              <div className="rounded-xl bg-bronze-soft px-3 py-2 text-xs text-bronze">{error}</div>
            )}

            {tab === "SUGGEST" && (
              <div className="space-y-4">
                <p className="text-sm text-ink-muted">
                  Analyze your article&apos;s topic and keywords to propose matching photography or
                  generate a distinct typographic/icon cover.
                </p>
                <button
                  type="button"
                  onClick={handleAiSuggest}
                  disabled={loadingPhotos}
                  className="inline-flex items-center gap-2 rounded-pill bg-accent px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {loadingPhotos ? "Analyzing topic..." : "Generate cover suggestion"}
                </button>
                {photos.length > 0 && (
                  <div className="grid grid-cols-2 gap-2.5 pt-2">
                    {photos.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...value,
                            kind: p.provider,
                            imageUrl: p.imageUrl,
                            altText: p.altText,
                            creditName: p.creditName,
                            creditUrl: p.creditUrl,
                            license: p.license,
                          })
                        }
                        className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-hairline text-left"
                      >
                        <img
                          src={p.thumbUrl}
                          alt={p.altText}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
                          {p.creditName}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "PHOTOS" && (
              <div className="space-y-3">
                <form onSubmit={handleSearchPhotos} className="flex gap-2">
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search botany, architecture, cosmos, laboratory..."
                    className="flex-1 rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loadingPhotos}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-xs font-medium text-white"
                  >
                    <Search className="h-3.5 w-3.5" />
                    Search
                  </button>
                </form>
                <div className="grid max-h-64 grid-cols-2 gap-2.5 overflow-y-auto pr-1">
                  {photos.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        onChange({
                          ...value,
                          kind: p.provider,
                          imageUrl: p.imageUrl,
                          altText: p.altText,
                          creditName: p.creditName,
                          creditUrl: p.creditUrl,
                          license: p.license,
                        })
                      }
                      className="relative aspect-[4/3] overflow-hidden rounded-xl border border-hairline text-left hover:border-accent"
                    >
                      <img src={p.thumbUrl} alt={p.altText} className="h-full w-full object-cover" />
                      <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-[10px] text-white">
                        {p.creditName} · {p.provider}
                      </span>
                    </button>
                  ))}
                  {photos.length === 0 && !loadingPhotos && (
                    <p className="col-span-2 py-6 text-center text-xs text-ink-muted">
                      Search Unsplash, Pexels, and our curated library to browse licensed photos.
                    </p>
                  )}
                </div>
              </div>
            )}

            {tab === "ICON" && (
              <div className="space-y-4">
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-ink">Library Palette</span>
                  <div className="grid grid-cols-3 gap-2">
                    {COVER_PALETTES.map((pal) => (
                      <button
                        key={pal.key}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...value,
                            kind: "ICON_GRADIENT",
                            paletteKey: pal.key,
                            imageUrl: null,
                            creditName: null,
                            license: null,
                          })
                        }
                        style={{ background: pal.bgGradient, color: pal.inkColor }}
                        className={`rounded-xl border px-3 py-2 text-left text-xs font-medium ${
                          value.paletteKey === pal.key ? "border-accent ring-1 ring-accent" : "border-hairline"
                        }`}
                      >
                        {pal.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-ink">Subject Icon</span>
                  <div className="flex flex-wrap gap-1.5">
                    {COVER_ICON_OPTIONS.map((icon) => (
                      <button
                        key={icon}
                        type="button"
                        onClick={() =>
                          onChange({
                            ...value,
                            kind: "ICON_GRADIENT",
                            iconName: icon,
                            imageUrl: null,
                            creditName: null,
                            license: null,
                          })
                        }
                        className={`rounded-xl border px-2.5 py-1.5 text-xs ${
                          value.iconName === icon
                            ? "border-accent bg-accent-soft font-medium text-accent-ink"
                            : "border-hairline bg-canvas text-ink-muted"
                        }`}
                      >
                        {icon}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === "UPLOAD" && (
              <div className="rounded-2xl border border-dashed border-hairline bg-canvas p-6 text-center">
                <Upload className="mx-auto h-7 w-7 text-ink-muted" />
                <p className="mt-2 text-sm font-medium text-ink">Upload your own cover artwork</p>
                <p className="mt-1 text-xs text-ink-muted">PNG, JPEG, WebP, or GIF up to 15 MB.</p>
                <label className="mt-4 inline-block cursor-pointer rounded-pill bg-accent px-4 py-2 text-xs font-medium text-white">
                  {uploading ? "Uploading..." : "Choose image file"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>
              </div>
            )}

            <div className="flex justify-end border-t border-hairline pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-pill bg-ink px-5 py-2 text-xs font-medium text-canvas hover:opacity-90"
              >
                Use this cover
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
