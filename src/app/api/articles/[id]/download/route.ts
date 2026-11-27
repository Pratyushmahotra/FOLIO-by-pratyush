import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";
import { hashIdentifier } from "@/lib/auth/otp";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { createLocalSignedToken, getStorage, verifyLocalSignedToken } from "@/lib/storage";
import { applyPdfWatermark } from "@/lib/pdf/watermark";

/**
 * POST: Accepts personal-study terms (if needed), enforces per-user rate limits,
 * and returns a 60-second HMAC-signed download URL tied to the logged-in user.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const { id } = await params;

    const body = (await req.json().catch(() => ({}))) as { acceptTerms?: boolean };

    if (!user.termsAcceptedAt && !body.acceptTerms) {
      return NextResponse.json(
        { error: "You must accept the personal-study terms before downloading." },
        { status: 400 }
      );
    }

    if (!user.termsAcceptedAt && body.acceptTerms) {
      await prisma.user.update({
        where: { id: user.id },
        data: { termsAcceptedAt: new Date() },
      });
    }

    const article = await prisma.article.findUnique({
      where: { id },
      include: {
        documents: {
          include: { versions: { orderBy: { versionNum: "desc" }, take: 1 } },
        },
      },
    });
    if (!article || article.status !== "PUBLISHED" || !article.allowDownload) {
      return NextResponse.json(
        { error: "Downloads are not enabled for this publication." },
        { status: 403 }
      );
    }

    const rl = checkRateLimit(`download:${user.id}`, 10, 60 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Hourly download limit reached. Try again in ${rl.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const token = createLocalSignedToken(
      `article:${article.id}`,
      60,
      user.id,
      `${article.slug}.pdf`
    );

    return NextResponse.json({
      ok: true,
      downloadUrl: `/api/articles/${article.id}/download?token=${encodeURIComponent(token)}`,
      expiresInSeconds: 60,
      notice: "For personal study only. Redistribution or re-uploading elsewhere is prohibited.",
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Download preparation failed" }, { status: 500 });
  }
}

/**
 * GET: Verifies the short-lived token + authenticated session, generates or watermarks
 * the PDF for the requesting user, logs DownloadLog, and streams the file.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const token = req.nextUrl.searchParams.get("token");

    if (!token) {
      return NextResponse.json({ error: "Missing download token" }, { status: 400 });
    }

    const verified = verifyLocalSignedToken(token);
    if (!verified || verified.key !== `article:${id}` || verified.userId !== user.id) {
      return NextResponse.json({ error: "Invalid or expired download link" }, { status: 403 });
    }

    const article = await prisma.article.findUnique({
      where: { id },
      include: {
        author: { include: { profile: true } },
        documents: {
          include: { versions: { orderBy: { versionNum: "desc" }, take: 1 } },
        },
      },
    });
    if (!article) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    let outBuffer: Buffer;
    let docId: string | null = null;
    const attachedDoc = article.documents[0];
    const latestVersion = attachedDoc?.versions[0];

    if (
      attachedDoc &&
      latestVersion &&
      path.extname(attachedDoc.originalName).toLowerCase() === ".pdf"
    ) {
      docId = attachedDoc.id;
      const rawPdf = await getStorage().getObjectBuffer(latestVersion.storageKey);
      outBuffer = await applyPdfWatermark(rawPdf, {
        userId: user.id,
        handle: user.handle,
      });
    } else {
      // Generate a clean scholarly PDF directly from the article text with watermark
      const pdfDoc = await PDFDocument.create();
      const serif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
      const serifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
      let page = pdfDoc.addPage([595, 842]);
      let y = 780;

      page.drawText(article.title.slice(0, 85), {
        x: 52,
        y,
        size: 18,
        font: serifBold,
        color: rgb(0.12, 0.11, 0.1),
      });
      y -= 24;
      page.drawText(
        `By ${article.author.profile?.displayName || article.author.handle} (@${article.author.handle})`,
        { x: 52, y, size: 11, font: serif, color: rgb(0.4, 0.38, 0.35) }
      );
      y -= 28;

      const words = (article.plainText || article.subtitle || article.title).split(/\s+/);
      let line = "";
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (test.length > 82) {
          if (y < 70) {
            page = pdfDoc.addPage([595, 842]);
            y = 780;
          }
          page.drawText(line, { x: 52, y, size: 11, font: serif, color: rgb(0.15, 0.14, 0.13) });
          y -= 16;
          line = word;
        } else {
          line = test;
        }
      }
      if (line) {
        page.drawText(line, { x: 52, y, size: 11, font: serif, color: rgb(0.15, 0.14, 0.13) });
      }

      const raw = Buffer.from(await pdfDoc.save());
      outBuffer = await applyPdfWatermark(raw, { userId: user.id, handle: user.handle });
    }

    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0] || "127.0.0.1";
    await prisma.downloadLog.create({
      data: {
        userId: user.id,
        articleId: article.id,
        documentId: docId,
        ipHash: hashIdentifier(clientIp),
        userAgent: req.headers.get("user-agent")?.slice(0, 250) ?? null,
        watermarked: true,
      },
    });

    return new NextResponse(new Uint8Array(outBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${article.slug}-study-copy.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("download error:", err);
    return NextResponse.json({ error: "Failed to generate protected download" }, { status: 500 });
  }
}
