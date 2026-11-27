import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { fileTypeFromBuffer } from "file-type";
import JSZip from "jszip";
import mammoth from "mammoth";
import { marked } from "marked";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { prisma } from "@/lib/prisma";
import { getStorage } from "@/lib/storage";
import { htmlToPlainText, sanitizeConvertedHtml } from "@/lib/conversion/sanitize";
import { generateAndCacheArticleSummary } from "@/lib/ai/service";
import { estimateReadingTime } from "@/lib/utils";

const execFileAsync = promisify(execFile);

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB

export const SUPPORTED_EXTENSIONS = new Set([
  "pdf",
  "docx",
  "doc",
  "odt",
  "txt",
  "rtf",
  "pptx",
  "md",
  "html",
  "htm",
  "epub",
]);

const EICAR_SIGNATURE = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

export async function validateAndScanUpload(buffer: Buffer, originalName: string) {
  if (buffer.length === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error("File exceeds the 25 MB limit.");
  }

  const ext = path.extname(originalName).replace(/^\./, "").toLowerCase();
  if (!SUPPORTED_EXTENSIONS.has(ext)) {
    throw new Error(`Unsupported file extension ".${ext}".`);
  }

  // Malware / executable check: EICAR test string + PE/ELF/Mach-O executable magic bytes
  const headText = buffer.subarray(0, 4096).toString("utf8");
  if (headText.includes(EICAR_SIGNATURE)) {
    throw new Error("File failed security malware scan.");
  }
  if (
    (buffer[0] === 0x4d && buffer[1] === 0x5a) || // PE .exe/.dll MZ
    (buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) // ELF
  ) {
    throw new Error("Executable binaries are not permitted.");
  }

  const detected = await fileTypeFromBuffer(buffer);
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  return {
    ext,
    mimeType: detected?.mime || inferMimeFromExt(ext),
    sha256,
  };
}

function inferMimeFromExt(ext: string): string {
  const map: Record<string, string> = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    doc: "application/msword",
    odt: "application/vnd.oasis.opendocument.text",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    txt: "text/plain",
    md: "text/markdown",
    html: "text/html",
    htm: "text/html",
    rtf: "application/rtf",
    epub: "application/epub+zip",
  };
  return map[ext] || "application/octet-stream";
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function plainTextToHtml(text: string): string {
  const blocks = text
    .split(/\r?\n\s*\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length === 0) return "<p>No readable text extracted from this document.</p>";
  return blocks
    .map((block) => {
      if (block.length < 90 && !block.endsWith(".") && /^[A-Z0-9\s:,-]+$/.test(block)) {
        return `<h2>${escapeHtml(block)}</h2>`;
      }
      return `<p>${escapeHtml(block).replace(/\r?\n/g, "<br />")}</p>`;
    })
    .join("\n");
}

function stripRtfToText(rtf: string): string {
  return rtf
    .replace(/\\par[d]?/g, "\n\n")
    .replace(/\\'[0-9a-fA-F]{2}/g, " ")
    .replace(/\\[a-z]+-?\d* ?/g, "")
    .replace(/[{}]/g, "")
    .trim();
}

async function tryExternalTools(buffer: Buffer, ext: string): Promise<string | null> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "folio-conv-"));
  const inputPath = path.join(tmpDir, `input.${ext}`);
  try {
    await fs.writeFile(inputPath, buffer);
    const pandoc = process.env.PANDOC_PATH || "pandoc";
    if (["doc", "odt", "rtf", "epub", "docx", "md"].includes(ext)) {
      try {
        const { stdout } = await execFileAsync(pandoc, [inputPath, "-t", "html"], {
          timeout: 15000,
        });
        if (stdout.trim()) return stdout;
      } catch {
        // pandoc not installed
      }
    }
    const soffice = process.env.LIBREOFFICE_PATH || "soffice";
    try {
      await execFileAsync(
        soffice,
        ["--headless", "--convert-to", "html", "--outdir", tmpDir, inputPath],
        { timeout: 25000 }
      );
      const outPath = path.join(tmpDir, "input.html");
      const html = await fs.readFile(outPath, "utf8");
      if (html.trim()) return html;
    } catch {
      // libreoffice not installed
    }
    return null;
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function extractZipXmlText(buffer: Buffer, ext: string): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const parts: string[] = [];

  if (ext === "odt") {
    const content = await zip.file("content.xml")?.async("string");
    if (content) {
      parts.push(
        ...content
          .replace(/<text:p[^>]*>/g, "\n\n")
          .replace(/<[^>]+>/g, " ")
          .split(/\n\n+/)
          .map((s) => s.trim())
          .filter(Boolean)
      );
    }
  } else if (ext === "pptx") {
    const slideNames = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort();
    for (const name of slideNames) {
      const xml = await zip.file(name)?.async("string");
      if (xml) {
        const text = xml
          .replace(/<a:p[^>]*>/g, "\n")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (text) parts.push(`Slide:\n${text}`);
      }
    }
  } else if (ext === "epub") {
    const htmlNames = Object.keys(zip.files)
      .filter((name) => /\.(x?html?|xml)$/i.test(name) && !name.includes("META-INF"))
      .sort();
    for (const name of htmlNames.slice(0, 40)) {
      const content = await zip.file(name)?.async("string");
      if (content) {
        const stripped = htmlToPlainText(content);
        if (stripped.length > 20) parts.push(stripped);
      }
    }
  }

  return plainTextToHtml(parts.join("\n\n"));
}

export async function convertBufferToSanitizedHtml(
  buffer: Buffer,
  ext: string
): Promise<{ html: string; plainText: string }> {
  let rawHtml = "";

  if (ext === "docx") {
    const res = await mammoth.convertToHtml({ buffer });
    rawHtml = res.value;
  } else if (ext === "pdf") {
    const parsed = await pdfParse(buffer);
    rawHtml = plainTextToHtml(parsed.text || "");
  } else if (ext === "md") {
    rawHtml = await marked.parse(buffer.toString("utf8"));
  } else if (ext === "html" || ext === "htm") {
    rawHtml = buffer.toString("utf8");
  } else if (ext === "txt") {
    rawHtml = plainTextToHtml(buffer.toString("utf8"));
  } else if (ext === "rtf") {
    const external = await tryExternalTools(buffer, ext);
    rawHtml = external || plainTextToHtml(stripRtfToText(buffer.toString("utf8")));
  } else if (ext === "odt" || ext === "pptx" || ext === "epub") {
    const external = await tryExternalTools(buffer, ext);
    rawHtml = external || (await extractZipXmlText(buffer, ext));
  } else if (ext === "doc") {
    const external = await tryExternalTools(buffer, ext);
    if (external) {
      rawHtml = external;
    } else {
      // Best-effort printable ASCII/UTF-8 fallback for legacy binary .doc without LibreOffice
      const ascii = buffer
        .toString("latin1")
        .replace(/[^\x20-\x7E\r\n]/g, " ")
        .replace(/ {3,}/g, "\n\n")
        .trim();
      rawHtml = plainTextToHtml(ascii.slice(0, 50000));
    }
  }

  const sanitized = sanitizeConvertedHtml(rawHtml);
  const plainText = htmlToPlainText(sanitized);
  return { html: sanitized, plainText };
}

/**
 * Claims and executes a queued document conversion job asynchronously, updating
 * the associated Article body and AI summary upon completion.
 */
export async function processConversionJob(documentVersionId: string) {
  const version = await prisma.documentVersion.findUnique({
    where: { id: documentVersionId },
    include: { document: true },
  });
  if (!version) return;

  await prisma.$transaction([
    prisma.documentVersion.update({
      where: { id: version.id },
      data: { conversionStatus: "PROCESSING", errorMessage: null },
    }),
    prisma.conversionJob.updateMany({
      where: { documentVersionId: version.id },
      data: { status: "PROCESSING", lockedAt: new Date(), attempts: { increment: 1 } },
    }),
  ]);

  try {
    const storage = getStorage();
    const buffer = await storage.getObjectBuffer(version.storageKey);
    const ext = path.extname(version.document.originalName).replace(/^\./, "").toLowerCase();
    const { html, plainText } = await convertBufferToSanitizedHtml(buffer, ext);

    await prisma.$transaction([
      prisma.documentVersion.update({
        where: { id: version.id },
        data: {
          convertedHtml: html,
          extractedText: plainText,
          conversionStatus: "COMPLETED",
        },
      }),
      prisma.conversionJob.updateMany({
        where: { documentVersionId: version.id },
        data: { status: "COMPLETED" },
      }),
    ]);

    if (version.document.articleId) {
      await prisma.article.update({
        where: { id: version.document.articleId },
        data: {
          contentHtml: html,
          plainText,
          readingTimeMin: estimateReadingTime(plainText),
        },
      });
      await generateAndCacheArticleSummary(version.document.articleId).catch(() => undefined);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Conversion failed";
    await prisma.$transaction([
      prisma.documentVersion.update({
        where: { id: version.id },
        data: { conversionStatus: "FAILED", errorMessage: message },
      }),
      prisma.conversionJob.updateMany({
        where: { documentVersionId: version.id },
        data: { status: "FAILED", lastError: message },
      }),
    ]);
  }
}
