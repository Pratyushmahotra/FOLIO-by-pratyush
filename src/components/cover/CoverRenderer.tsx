"use client";

import React from "react";
import Image from "next/image";
import {
  Atom,
  BookOpen,
  Brain,
  Compass,
  Cpu,
  Dna,
  Feather,
  FlaskConical,
  Globe,
  Landmark,
  Layers,
  Leaf,
  Microscope,
  Orbit,
  Scale,
  Sparkles,
} from "lucide-react";
import { getPaletteByKey } from "@/lib/media/covers";
import { cn } from "@/lib/utils";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  BookOpen,
  Atom,
  Compass,
  Microscope,
  Cpu,
  Leaf,
  Scale,
  Landmark,
  Feather,
  Orbit,
  Dna,
  Brain,
  Globe,
  FlaskConical,
  Layers,
  Sparkles,
};

const TINY_BLUR_DATA_URL =
  "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iOCIgaGVpZ2h0PSI4IiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxyZWN0IHdpZHRoPSI4IiBoZWlnaHQ9IjgiIGZpbGw9IiNGM0VGRTgiLz48L3N2Zz4=";

export interface CoverVisualData {
  kind: string;
  imageUrl?: string | null;
  iconName?: string | null;
  paletteKey?: string | null;
  aspectRatio?: string | null;
  altText: string;
  creditName?: string | null;
  creditUrl?: string | null;
  license?: string | null;
}

const ASPECT_CLASS: Record<string, string> = {
  "3/4": "aspect-[3/4]",
  "4/5": "aspect-[4/5]",
  "1/1": "aspect-square",
  "4/3": "aspect-[4/3]",
  "16/9": "aspect-video",
};

export function CoverRenderer({
  cover,
  title,
  categoryName,
  className,
  showCredit = false,
  priority = false,
}: {
  cover?: CoverVisualData | null;
  title: string;
  categoryName?: string | null;
  className?: string;
  showCredit?: boolean;
  priority?: boolean;
}) {
  const palette = getPaletteByKey(cover?.paletteKey);
  const aspectClass = ASPECT_CLASS[cover?.aspectRatio || "3/4"] || "aspect-[3/4]";
  const IconComp = ICON_MAP[cover?.iconName || "BookOpen"] || BookOpen;

  if (
    cover &&
    (cover.kind === "UPLOAD" || cover.kind === "UNSPLASH" || cover.kind === "PEXELS") &&
    cover.imageUrl
  ) {
    const isLocalSigned = cover.imageUrl.startsWith("/api/");
    return (
      <div className={cn("relative w-full overflow-hidden bg-surface-muted", aspectClass, className)}>
        <Image
          src={cover.imageUrl}
          alt={cover.altText || title}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          placeholder="blur"
          blurDataURL={TINY_BLUR_DATA_URL}
          unoptimized={isLocalSigned}
          priority={priority}
          className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        {showCredit && cover.creditName && (
          <div className="absolute bottom-2 right-2 rounded-pill bg-canvas/85 px-2.5 py-1 text-[11px] text-ink backdrop-blur-sm">
            Photo by{" "}
            {cover.creditUrl ? (
              <a
                href={cover.creditUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium underline"
              >
                {cover.creditName}
              </a>
            ) : (
              cover.creditName
            )}
            {cover.license ? ` · ${cover.license}` : ""}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={cover?.altText || title}
      style={{ background: palette.bgGradient, color: palette.inkColor }}
      className={cn(
        "relative flex w-full flex-col justify-between overflow-hidden p-5",
        aspectClass,
        className
      )}
    >
      {/* Subtle geometric paper accent */}
      <div
        aria-hidden="true"
        style={{ borderColor: palette.accentColor }}
        className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full border opacity-15"
      />
      <div className="flex items-center justify-between gap-2">
        <span
          style={{ color: palette.accentColor }}
          className="text-[11px] font-semibold uppercase tracking-[0.14em]"
        >
          {categoryName || "Monograph"}
        </span>
        <span
          style={{ backgroundColor: "rgba(255,255,255,0.55)", color: palette.accentColor }}
          className="flex h-9 w-9 items-center justify-center rounded-2xl shadow-sm"
        >
          <IconComp className="h-4 w-4" />
        </span>
      </div>

      <div className="my-auto py-3">
        <p className="line-clamp-4 font-serif text-lg font-semibold leading-snug tracking-tight">
          {title}
        </p>
      </div>

      <div className="flex items-center justify-between border-t border-black/10 pt-2.5 text-[11px] opacity-75">
        <span>Folio Edition</span>
        <span style={{ color: palette.accentColor }} className="font-medium">
          {cover?.kind === "TYPOGRAPHIC" ? "Typographic" : "Curated Icon"}
        </span>
      </div>
    </div>
  );
}
