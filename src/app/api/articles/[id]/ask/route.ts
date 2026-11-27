import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getAIProvider } from "@/lib/ai/provider";
import { checkRateLimit } from "@/lib/auth/rate-limit";

const askSchema = z.object({
  question: z.string().min(3).max(600),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] || "local";
  const rl = checkRateLimit(`ai:ask:${ip}:${id}`, 20, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Rate limit reached. Try again in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const parsed = askSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Please enter a valid question." }, { status: 400 });
  }

  const article = await prisma.article.findUnique({ where: { id } });
  if (!article || article.status !== "PUBLISHED") {
    return NextResponse.json({ error: "Article not found" }, { status: 404 });
  }

  try {
    const res = await getAIProvider().answerPaperQuestion({
      title: article.title,
      context: article.plainText || article.subtitle || article.title,
      question: parsed.data.question,
    });
    return NextResponse.json({
      ok: true,
      answer: res.answer,
      provider: res.provider,
      modelName: res.modelName,
      aiLabeled: true,
    });
  } catch (err) {
    console.error("ask paper AI error:", err);
    return NextResponse.json(
      { error: "AI assistant is temporarily unavailable. Please read the full text directly." },
      { status: 503 }
    );
  }
}
