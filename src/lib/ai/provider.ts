import { GoogleGenAI } from "@google/genai";
import Anthropic from "@anthropic-ai/sdk";

export interface AIGenerationInput {
  title: string;
  text: string;
}

export interface AISummaryOutput {
  gist: string;
  suggestedTags: string[];
  suggestedTopics: string[];
  provider: string;
  modelName: string;
}

export interface AIProvider {
  name: string;
  modelName: string;
  summarizeArticle(input: AIGenerationInput): Promise<AISummaryOutput>;
  answerPaperQuestion(params: {
    title: string;
    context: string;
    question: string;
  }): Promise<{ answer: string; provider: string; modelName: string }>;
}

const STOP_WORDS = new Set([
  "about", "above", "after", "again", "against", "among", "because", "before", "being", "below",
  "between", "could", "during", "every", "first", "found", "further", "having", "hence", "however",
  "into", "large", "later", "least", "might", "more", "most", "other", "should", "since", "small",
  "some", "study", "such", "than", "that", "their", "them", "then", "there", "these", "they",
  "this", "those", "through", "under", "until", "using", "very", "what", "when", "where", "which",
  "while", "with", "within", "without", "would", "paper", "article", "research", "results",
]);

function extractiveSummary(title: string, text: string): { gist: string; tags: string[]; topics: string[] } {
  const clean = text.replace(/\s+/g, " ").trim();
  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 30);

  const gist =
    sentences.slice(0, 2).join(" ").slice(0, 280) ||
    `An exploration of ${title.toLowerCase()}, examining key arguments, evidence, and practical implications.`;

  const freq = new Map<string, number>();
  const tokens = `${title} ${title} ${clean}`.toLowerCase().match(/[a-z]{5,18}/g) || [];
  for (const tok of tokens) {
    if (STOP_WORDS.has(tok)) continue;
    freq.set(tok, (freq.get(tok) || 0) + 1);
  }
  const topWords = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([w]) => w);

  return {
    gist: gist.endsWith(".") ? gist : `${gist}.`,
    tags: topWords.length > 0 ? topWords : ["research", "analysis", "essay"],
    topics: topWords.slice(0, 3),
  };
}

class MockAIProvider implements AIProvider {
  name = "mock";
  modelName = "extractive-local-v1";

  async summarizeArticle(input: AIGenerationInput): Promise<AISummaryOutput> {
    const out = extractiveSummary(input.title, input.text);
    return {
      gist: out.gist,
      suggestedTags: out.tags,
      suggestedTopics: out.topics,
      provider: this.name,
      modelName: this.modelName,
    };
  }

  async answerPaperQuestion(params: {
    title: string;
    context: string;
    question: string;
  }) {
    const qTerms = params.question
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 3 && !STOP_WORDS.has(w));
    const sentences = params.context
      .replace(/\s+/g, " ")
      .split(/(?<=[.!?])\s+/)
      .filter((s) => s.length > 25);

    const ranked = sentences
      .map((s) => {
        const lower = s.toLowerCase();
        const hits = qTerms.reduce((acc, t) => acc + (lower.includes(t) ? 1 : 0), 0);
        return { s, hits };
      })
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 3);

    const answer =
      ranked.length > 0 && ranked[0].hits > 0
        ? `Based on "${params.title}", here are the closest passages addressing your question:\n\n${ranked
            .map((r) => `• ${r.s}`)
            .join("\n")}`
        : `From "${params.title}": ${sentences.slice(0, 2).join(" ") || "No additional matching passage found in this text."}`;

    return { answer, provider: this.name, modelName: this.modelName };
  }
}

class GeminiAIProvider implements AIProvider {
  name = "gemini";
  modelName: string;
  private client: GoogleGenAI;

  constructor() {
    this.modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash";
    this.client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }

  async summarizeArticle(input: AIGenerationInput): Promise<AISummaryOutput> {
    const prompt = `You are a calm editorial assistant for a research library.
Given the title and text below, return strict JSON with:
- "gist": a concise 2-3 sentence summary (under 280 chars)
- "suggestedTags": array of 3-5 lowercase single/hyphenated tags
- "suggestedTopics": array of 2-3 visual cover search keywords

Title: ${input.title}
Content:
${input.text.slice(0, 8000)}`;

    const res = await this.client.models.generateContent({
      model: this.modelName,
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });

    const parsed = JSON.parse(res.text || "{}") as {
      gist?: string;
      suggestedTags?: string[];
      suggestedTopics?: string[];
    };
    const fallback = extractiveSummary(input.title, input.text);
    return {
      gist: parsed.gist || fallback.gist,
      suggestedTags: Array.isArray(parsed.suggestedTags) ? parsed.suggestedTags.slice(0, 5) : fallback.tags,
      suggestedTopics: Array.isArray(parsed.suggestedTopics)
        ? parsed.suggestedTopics.slice(0, 3)
        : fallback.topics,
      provider: this.name,
      modelName: this.modelName,
    };
  }

  async answerPaperQuestion(params: {
    title: string;
    context: string;
    question: string;
  }) {
    const res = await this.client.models.generateContent({
      model: this.modelName,
      contents: `Answer the reader's question grounded strictly in the following article ("${params.title}"). Be concise, scholarly, and honest if the text does not cover the question.\n\nArticle excerpt:\n${params.context.slice(0, 12000)}\n\nQuestion: ${params.question}`,
    });
    return {
      answer: res.text || "Unable to formulate an answer from the text.",
      provider: this.name,
      modelName: this.modelName,
    };
  }
}

class AnthropicAIProvider implements AIProvider {
  name = "anthropic";
  modelName: string;
  private client: Anthropic;

  constructor() {
    this.modelName = process.env.ANTHROPIC_MODEL || "claude-3-5-sonnet-latest";
    this.client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }

  async summarizeArticle(input: AIGenerationInput): Promise<AISummaryOutput> {
    const msg = await this.client.messages.create({
      model: this.modelName,
      max_tokens: 400,
      messages: [
        {
          role: "user",
          content: `Return ONLY valid JSON with keys "gist" (2-3 sentence summary, <280 chars), "suggestedTags" (3-5 lowercase tags), "suggestedTopics" (2-3 cover photo search keywords).\nTitle: ${input.title}\nText:\n${input.text.slice(0, 8000)}`,
        },
      ],
    });
    const textBlock = msg.content.find((b) => b.type === "text");
    const raw = textBlock && textBlock.type === "text" ? textBlock.text : "{}";
    const match = raw.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(match ? match[0] : "{}") as {
      gist?: string;
      suggestedTags?: string[];
      suggestedTopics?: string[];
    };
    const fallback = extractiveSummary(input.title, input.text);
    return {
      gist: parsed.gist || fallback.gist,
      suggestedTags: Array.isArray(parsed.suggestedTags) ? parsed.suggestedTags.slice(0, 5) : fallback.tags,
      suggestedTopics: Array.isArray(parsed.suggestedTopics)
        ? parsed.suggestedTopics.slice(0, 3)
        : fallback.topics,
      provider: this.name,
      modelName: this.modelName,
    };
  }

  async answerPaperQuestion(params: {
    title: string;
    context: string;
    question: string;
  }) {
    const msg = await this.client.messages.create({
      model: this.modelName,
      max_tokens: 600,
      messages: [
        {
          role: "user",
          content: `Answer concisely based only on "${params.title}":\n${params.context.slice(0, 12000)}\n\nQuestion: ${params.question}`,
        },
      ],
    });
    const textBlock = msg.content.find((b) => b.type === "text");
    return {
      answer: textBlock && textBlock.type === "text" ? textBlock.text : "No answer generated.",
      provider: this.name,
      modelName: this.modelName,
    };
  }
}

export function getAIProvider(): AIProvider {
  const choice = (process.env.AI_PROVIDER || "mock").toLowerCase();
  if (choice === "gemini" && process.env.GEMINI_API_KEY) {
    return new GeminiAIProvider();
  }
  if (choice === "anthropic" && process.env.ANTHROPIC_API_KEY) {
    return new AnthropicAIProvider();
  }
  return new MockAIProvider();
}
