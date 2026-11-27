export interface CoverPalette {
  key: string;
  name: string;
  bgGradient: string;
  accentColor: string;
  inkColor: string;
}

export const COVER_PALETTES: CoverPalette[] = [
  {
    key: "sage-linen",
    name: "Sage Linen",
    bgGradient: "linear-gradient(145deg, #E5EDE7 0%, #F4F1EA 100%)",
    accentColor: "#2E5A4E",
    inkColor: "#1E3A32",
  },
  {
    key: "warm-ochre",
    name: "Warm Ochre",
    bgGradient: "linear-gradient(145deg, #F3E5D0 0%, #FAF4E8 100%)",
    accentColor: "#8C5E3C",
    inkColor: "#4A2E1A",
  },
  {
    key: "slate-mist",
    name: "Slate Mist",
    bgGradient: "linear-gradient(145deg, #DCE4EB 0%, #F1F4F7 100%)",
    accentColor: "#3A546B",
    inkColor: "#1F2F3D",
  },
  {
    key: "rose-vellum",
    name: "Rose Vellum",
    bgGradient: "linear-gradient(145deg, #EFE0DE 0%, #FBF5F4 100%)",
    accentColor: "#7D4444",
    inkColor: "#422121",
  },
  {
    key: "dusk-indigo",
    name: "Dusk Indigo",
    bgGradient: "linear-gradient(145deg, #E2E1EE 0%, #F5F4F9 100%)",
    accentColor: "#49467A",
    inkColor: "#242245",
  },
  {
    key: "moss-parchment",
    name: "Moss Parchment",
    bgGradient: "linear-gradient(145deg, #E4E8D8 0%, #F6F7F0 100%)",
    accentColor: "#4D5D33",
    inkColor: "#293319",
  },
];

export const COVER_ICON_OPTIONS = [
  "BookOpen",
  "Atom",
  "Compass",
  "Microscope",
  "Cpu",
  "Leaf",
  "Scale",
  "Landmark",
  "Feather",
  "Orbit",
  "Dna",
  "Brain",
  "Globe",
  "FlaskConical",
  "Layers",
  "Sparkles",
] as const;

export const ASPECT_RATIO_OPTIONS = ["3/4", "4/5", "1/1", "4/3"] as const;

export interface StockPhotoResult {
  id: string;
  provider: "UNSPLASH" | "PEXELS";
  imageUrl: string;
  thumbUrl: string;
  altText: string;
  creditName: string;
  creditUrl: string;
  license: string;
  sourceUrl: string;
}

export function getPaletteByKey(key?: string | null): CoverPalette {
  return COVER_PALETTES.find((p) => p.key === key) || COVER_PALETTES[0];
}

/**
 * Curated offline library used when Unsplash/Pexels API keys are absent or offline,
 * ensuring free-licence photo selection & attribution always works cleanly.
 */
const CURATED_FALLBACK_PHOTOS: StockPhotoResult[] = [
  {
    id: "curated-arch-1",
    provider: "UNSPLASH",
    imageUrl: "https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=900&q=80",
    thumbUrl: "https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=400&q=70",
    altText: "Sunlit historic library shelves lined with classic research volumes",
    creditName: "Janko Ferlič",
    creditUrl: "https://unsplash.com/@itfeelslikefilm",
    license: "Unsplash License",
    sourceUrl: "https://unsplash.com/photos/sfL_QOnmy00",
  },
  {
    id: "curated-botany-2",
    provider: "UNSPLASH",
    imageUrl: "https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?auto=format&fit=crop&w=900&q=80",
    thumbUrl: "https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?auto=format&fit=crop&w=400&q=70",
    altText: "Close-up botanical photograph of green fern fronds in soft daylight",
    creditName: "Teemu Paananen",
    creditUrl: "https://unsplash.com/@xteemu",
    license: "Unsplash License",
    sourceUrl: "https://unsplash.com/photos/OOE4xAnBhKo",
  },
  {
    id: "curated-arch-3",
    provider: "UNSPLASH",
    imageUrl: "https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=900&q=80",
    thumbUrl: "https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=400&q=70",
    altText: "Minimalist architectural interior bathed in warm morning shadows",
    creditName: "Spacejoy",
    creditUrl: "https://unsplash.com/@spacejoy",
    license: "Unsplash License",
    sourceUrl: "https://unsplash.com/photos/YnLJ3rM4CIs",
  },
  {
    id: "curated-science-4",
    provider: "UNSPLASH",
    imageUrl: "https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&w=900&q=80",
    thumbUrl: "https://images.unsplash.com/photo-1532094349884-543bc11b234d?auto=format&fit=crop&w=400&q=70",
    altText: "Laboratory glassware and analytical instrumentation in soft focus",
    creditName: "Hans Reniers",
    creditUrl: "https://unsplash.com/@hansreniers",
    license: "Unsplash License",
    sourceUrl: "https://unsplash.com/photos/lQGJCMY5qcM",
  },
  {
    id: "curated-cosmos-5",
    provider: "UNSPLASH",
    imageUrl: "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=900&q=80",
    thumbUrl: "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=400&q=70",
    altText: "Deep space nebula filaments glowing across a quiet starfield",
    creditName: "NASA",
    creditUrl: "https://unsplash.com/@nasa",
    license: "Unsplash License (Public Domain NASA)",
    sourceUrl: "https://unsplash.com/photos/rTZW4f02zY8",
  },
  {
    id: "curated-notes-6",
    provider: "PEXELS",
    imageUrl: "https://images.pexels.com/photos/590493/pexels-photo-590493.jpeg?auto=compress&cs=tinysrgb&w=900",
    thumbUrl: "https://images.pexels.com/photos/590493/pexels-photo-590493.jpeg?auto=compress&cs=tinysrgb&w=400",
    altText: "Open hardcover research notebooks and fountain pen on a wooden desk",
    creditName: "Janko Ferlic",
    creditUrl: "https://www.pexels.com/@element5",
    license: "Pexels License",
    sourceUrl: "https://www.pexels.com/photo/book-library-590493/",
  },
];

export async function searchStockPhotos(query: string): Promise<StockPhotoResult[]> {
  const q = query.trim() || "library research";
  const results: StockPhotoResult[] = [];

  if (process.env.UNSPLASH_ACCESS_KEY) {
    try {
      const res = await fetch(
        `https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&per_page=8`,
        { headers: { Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}` } }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          results: Array<{
            id: string;
            alt_description: string | null;
            description: string | null;
            urls: { regular: string; small: string };
            links: { html: string };
            user: { name: string; links: { html: string } };
          }>;
        };
        for (const item of data.results || []) {
          results.push({
            id: `unsplash-${item.id}`,
            provider: "UNSPLASH",
            imageUrl: item.urls.regular,
            thumbUrl: item.urls.small,
            altText: item.alt_description || item.description || `Photo related to ${q}`,
            creditName: item.user.name,
            creditUrl: item.user.links.html,
            license: "Unsplash License",
            sourceUrl: item.links.html,
          });
        }
      }
    } catch (err) {
      console.warn("Unsplash search fallback:", err);
    }
  }

  if (process.env.PEXELS_API_KEY) {
    try {
      const res = await fetch(
        `https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=8`,
        { headers: { Authorization: process.env.PEXELS_API_KEY } }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          photos: Array<{
            id: number;
            alt: string | null;
            url: string;
            photographer: string;
            photographer_url: string;
            src: { large: string; medium: string };
          }>;
        };
        for (const p of data.photos || []) {
          results.push({
            id: `pexels-${p.id}`,
            provider: "PEXELS",
            imageUrl: p.src.large,
            thumbUrl: p.src.medium,
            altText: p.alt || `Photograph related to ${q}`,
            creditName: p.photographer,
            creditUrl: p.photographer_url,
            license: "Pexels License",
            sourceUrl: p.url,
          });
        }
      }
    } catch (err) {
      console.warn("Pexels search fallback:", err);
    }
  }

  if (results.length > 0) return results;

  // Deterministic filtered fallback from curated collection
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const scored = CURATED_FALLBACK_PHOTOS.map((photo) => {
    const hay = `${photo.altText} ${photo.creditName}`.toLowerCase();
    const score = terms.reduce((acc, t) => acc + (hay.includes(t) ? 1 : 0), 0);
    return { photo, score };
  }).sort((a, b) => b.score - a.score);

  return scored.map((s) => s.photo);
}

/**
 * Deterministic distinct icon+palette auto-cover based on title + keywords.
 */
export function buildAutoCoverSuggestion(title: string, keywords: string[]) {
  const seed = `${title}:${keywords.join(",")}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const palette = COVER_PALETTES[hash % COVER_PALETTES.length];
  const iconName = COVER_ICON_OPTIONS[(hash >> 3) % COVER_ICON_OPTIONS.length];
  const aspectRatio = ASPECT_RATIO_OPTIONS[(hash >> 5) % ASPECT_RATIO_OPTIONS.length];
  const kind = hash % 2 === 0 ? ("ICON_GRADIENT" as const) : ("TYPOGRAPHIC" as const);

  return {
    kind,
    paletteKey: palette.key,
    iconName,
    aspectRatio,
    altText: `Editorial ${palette.name.toLowerCase()} cover illustration for "${title}"`,
  };
}
