import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";
import { processConversionJob, validateAndScanUpload } from "@/lib/conversion/pipeline";
import { getStorage } from "@/lib/storage";
import { buildAutoCoverSuggestion } from "@/lib/media/covers";
import { slugify } from "@/lib/utils";
import { awardPoints } from "@/lib/points/ledger";

export async function POST(req: NextRequest) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const formData = await req.formData();

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please select a document file." }, { status: 400 });
    }

    const title = String(formData.get("title") || file.name.replace(/\.[^.]+$/, "")).trim();
    const subtitle = String(formData.get("subtitle") || "").trim();
    const categoryId = formData.get("categoryId") ? String(formData.get("categoryId")) : null;
    const allowDownload = formData.get("allowDownload") === "true";
    const publishNow = formData.get("publishNow") !== "false";

    const buffer = Buffer.from(await file.arrayBuffer());
    const validated = await validateAndScanUpload(buffer, file.name);

    const key = `documents/${user.id}/${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${validated.ext}`;
    const storedKey = await getStorage().putObject(key, buffer, validated.mimeType);

    const isVerifiedAuthor = ["VERIFIED", "REVIEWER", "MODERATOR", "ADMIN"].includes(user.role);
    const slug = `${slugify(title) || "paper"}-${crypto.randomBytes(3).toString("hex")}`;
    const autoCover = buildAutoCoverSuggestion(title, [validated.ext, "research"]);

    const article = await prisma.article.create({
      data: {
        slug,
        authorId: user.id,
        categoryId,
        title: title.slice(0, 200),
        subtitle: subtitle.slice(0, 320),
        contentHtml: "<p>Document is being converted into a clean reading edition...</p>",
        plainText: title,
        status: publishNow ? "PUBLISHED" : "DRAFT",
        articleType: "UPLOADED_DOC",
        isVerifiedAuthor,
        allowDownload,
        publishedAt: publishNow ? new Date() : null,
        coverVisual: {
          create: {
            kind: autoCover.kind,
            paletteKey: autoCover.paletteKey,
            iconName: autoCover.iconName,
            aspectRatio: autoCover.aspectRatio,
            altText: autoCover.altText,
          },
        },
      },
    });

    const document = await prisma.document.create({
      data: {
        articleId: article.id,
        uploaderId: user.id,
        originalName: file.name.slice(0, 240),
        mimeType: validated.mimeType,
        sizeBytes: buffer.length,
        sha256: validated.sha256,
        scanStatus: "CLEAN",
        versions: {
          create: {
            versionNum: 1,
            storageKey: storedKey,
            conversionStatus: "QUEUED",
            job: {
              create: { status: "QUEUED" },
            },
          },
        },
      },
      include: { versions: true },
    });

    const version = document.versions[0];
    await prisma.document.update({
      where: { id: document.id },
      data: { currentVersionId: version.id },
    });

    if (publishNow && isVerifiedAuthor) {
      await awardPoints({
        userId: user.id,
        reason: "UPLOAD_VERIFIED_DOCUMENT",
        refType: "ARTICLE",
        refId: article.id,
      });
    }

    // Dispatch background conversion job without blocking the HTTP response
    setTimeout(() => {
      processConversionJob(version.id).catch((err) => {
        console.error("Background conversion error:", err);
      });
    }, 50);

    return NextResponse.json(
      {
        ok: true,
        documentId: document.id,
        versionId: version.id,
        articleId: article.id,
        articleSlug: article.slug,
        status: version.conversionStatus,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Document upload failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
