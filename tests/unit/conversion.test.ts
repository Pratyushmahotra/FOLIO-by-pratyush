import { describe, expect, it } from "vitest";
import { convertBufferToSanitizedHtml, validateAndScanUpload } from "@/lib/conversion/pipeline";
import { sanitizeConvertedHtml } from "@/lib/conversion/sanitize";

describe("Document upload validation, conversion, and XSS sanitization", () => {
  it("strips dangerous scripts, iframes, and event handlers", () => {
    const dirty = `
      <h2>Research Findings</h2>
      <p onclick="alert('xss')">Safe paragraph</p>
      <script>fetch('https://evil.test')</script>
      <iframe src="https://evil.test"></iframe>
      <a href="javascript:alert(1)">Bad Link</a>
      <a href="https://doi.org/10.1000/test">Valid DOI</a>
    `;
    const clean = sanitizeConvertedHtml(dirty);
    expect(clean).toContain("<h2>Research Findings</h2>");
    expect(clean).toContain("Safe paragraph");
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("<iframe");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain('href="https://doi.org/10.1000/test"');
  });

  it("converts markdown and plain text buffers cleanly", async () => {
    const md = Buffer.from("# Abstract\n\nThis **study** examines *soil carbon*.", "utf8");
    const out = await convertBufferToSanitizedHtml(md, "md");
    expect(out.html).toContain("<h1>Abstract</h1>");
    expect(out.html).toContain("<strong>study</strong>");
    expect(out.plainText).toContain("This study examines soil carbon.");
  });

  it("rejects executable binaries and EICAR malware signatures", async () => {
    const exe = Buffer.from([0x4d, 0x5a, 0x90, 0x00]);
    await expect(validateAndScanUpload(exe, "paper.pdf")).rejects.toThrow(/Executable/);

    const eicar = Buffer.from(
      "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*",
      "utf8"
    );
    await expect(validateAndScanUpload(eicar, "notes.txt")).rejects.toThrow(/malware/i);
  });
});
