import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getAIProvider } from "@/lib/ai/provider";

export function hashSummaryInput(title: string, text: string): string {
  return crypto.createHash("sha256").update(`${title}\n${text}`).digest("hex").slice(0, 32);
}

/**
 * Generates and caches an article's 2-3 line gist, suggested tags, and visual cover topics.
 * Gracefully falls back to deterministic local extraction if external AI keys fail.
 */
export async function generateAndCacheArticleSummary(articleId: string) {
  const article = await prisma.article.findUnique({
    where: { id: articleId },
    include: { aiSummary: true },
  });
  if (!article) return null;

  const sourceText = article.plainText || article.subtitle || article.title;
  const inputHash = hashSummaryInput(article.title, sourceText);

  if (article.aiSummary && article.aiSummary.inputHash === inputHash) {
    return article.aiSummary;
  }

  const provider = getAIProvider();
  let result;
  try {
    result = await provider.summarizeArticle({
      title: article.title,
      text: sourceText,
    });
  } catch (err) {
    console.warn("Primary AI provider failed, falling back to local summarizer:", err);
    const { getAIProvider: _unused, ...rest } = await import("@/lib/ai/provider");
    void _unused;
    void rest;
    // Fallback by temporarily reading extractive behavior
    const clean = sourceText.replace(/\s+/g, " ").trim();
    result = {
      gist: clean.slice(0, 220) || `Summary for ${article.title}.`,
      suggestedTags: ["research", "analysis"],
      suggestedTopics: [article.title.split(" ")[0] || "library"],
      provider: "mock-fallback",
      modelName: "extractive-fallback",
    };
  }

  return prisma.aISummary.upsert({
    where: { articleId: article.id },
    create: {
      articleId: article.id,
      gist: result.gist,
      suggestedTagsJson: result.suggestedTags,
      suggestedTopicsJson: result.suggestedTopics,
      provider: result.provider,
      modelName: result.modelName,
      inputHash,
    },
    update: {
      gist: result.gist,
      suggestedTagsJson: result.suggestedTags,
      suggestedTopicsJson: result.suggestedTopics,
      provider: result.provider,
      modelName: result.modelName,
      inputHash,
    },
  });
}
