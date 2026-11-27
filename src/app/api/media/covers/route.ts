import { NextRequest, NextResponse } from "next/server";
import { getAIProvider } from "@/lib/ai/provider";
import { buildAutoCoverSuggestion, searchStockPhotos } from "@/lib/media/covers";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("q") || "";
  const photos = await searchStockPhotos(query);
  return NextResponse.json({ photos });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { title?: string; text?: string };
  const title = (body.title || "Untitled Monograph").trim();
  const text = (body.text || title).trim();

  let keywords: string[] = [];
  let suggestedTags: string[] = [];
  try {
    const ai = await getAIProvider().summarizeArticle({ title, text });
    keywords = ai.suggestedTopics;
    suggestedTags = ai.suggestedTags;
  } catch {
    keywords = title.split(/\s+/).slice(0, 3);
  }

  const photos = await searchStockPhotos(keywords.join(" ") || title);
  const autoCover = buildAutoCoverSuggestion(title, keywords);

  return NextResponse.json({
    keywords,
    suggestedTags,
    autoCover,
    photos: photos.slice(0, 4),
  });
}
