import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

/**
 * Applies a visible per-user personal-study watermark across every page of a PDF
 * to deter and trace unauthorized redistribution.
 */
export async function applyPdfWatermark(
  pdfBuffer: Buffer,
  options: {
    userId: string;
    handle: string;
    timestampIso?: string;
  }
): Promise<Buffer> {
  const doc = await PDFDocument.load(pdfBuffer, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const stampDate = (options.timestampIso || new Date().toISOString()).slice(0, 19).replace("T", " ");
  const footerText = `Folio Personal Study Copy • @${options.handle} (${options.userId}) • ${stampDate} UTC • Redistribution prohibited`;
  const diagonalText = `PERSONAL STUDY ONLY — @${options.handle}`;

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    page.drawText(footerText, {
      x: 28,
      y: 14,
      size: 7.5,
      font,
      color: rgb(0.4, 0.38, 0.35),
      opacity: 0.78,
    });
    page.drawText(diagonalText, {
      x: Math.max(40, width * 0.16),
      y: height * 0.48,
      size: 22,
      font,
      color: rgb(0.5, 0.48, 0.45),
      opacity: 0.12,
      rotate: degrees(32),
    });
  }

  const outBytes = await doc.save();
  return Buffer.from(outBytes);
}
