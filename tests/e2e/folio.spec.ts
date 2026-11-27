import { expect, test } from "@playwright/test";

test.describe("Folio core E2E flows", () => {
  test("sign up via OTP, publish article, follow, chat, upload doc, and download study PDF", async ({
    page,
  }) => {
    const uniqueEmail = `e2e.${Date.now()}@university.edu`;

    // 1. Home masonry feed loads
    await page.goto("/");
    await expect(page.getByText("A quiet, visual library for serious writing.")).toBeVisible();

    // 2. OTP Sign Up
    await page.goto("/login");
    await page.getByLabel("Email address").fill(uniqueEmail);
    await page.getByLabel(/Display name/).fill("E2E Researcher");
    await page.getByRole("button", { name: "Send one-time code" }).click();

    const codeButton = page.locator("form button.font-mono");
    await expect(codeButton).toBeVisible();
    await codeButton.click();
    await page.getByRole("button", { name: "Verify & continue" }).click();
    await expect(page).toHaveURL(/\/settings/);

    // 3. Publish article
    await page.goto("/write");
    await page.getByPlaceholder("Title of your article or research note...").fill("Playwright Hydrology Monograph");
    await page.locator(".ProseMirror").fill("Porous urban soils retain rainwater and lower thermal heat islands.");
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page).toHaveURL(/\/articles\/playwright-hydrology-monograph-/);

    // 4. Download protected study PDF (terms gate -> signed PDF response)
    await page.getByRole("button", { name: "Study PDF" }).click();
    await page.getByRole("checkbox").check();
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download watermarked PDF" }).click(),
    ]);
    expect(download.suggestedFilename()).toContain("study-copy.pdf");

    // 5. Follow a seeded author
    await page.goto("/profile/elena_vance");
    await page.getByRole("button", { name: /^Follow$/ }).click();
    await expect(page.getByRole("button", { name: "Following" })).toBeVisible();

    // 6. Upload & convert a markdown document
    await page.goto("/upload");
    await page.locator('input[type="file"]').setInputFiles({
      name: "field-notes.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("# Field Notes\n\nMeasured soil moisture across 12 stations.", "utf8"),
    });
    await page.getByRole("button", { name: "Upload & convert" }).click();
    await expect(page.getByText("Conversion complete")).toBeVisible({ timeout: 15_000 });

    // 7. Open chat reading circle and post a message
    await page.goto("/chat");
    await page.getByRole("button", { name: /Circles/ }).click();
    await page.getByText("Urban Hydrology & Sponge Cities Reading Circle").click();
    await page.getByPlaceholder("Write a thoughtful message...").fill("Hello from the E2E reading circle!");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Hello from the E2E reading circle!")).toBeVisible();
  });
});
