import { describe, expect, it } from "vitest";
import { POINTS_CONFIG } from "@/lib/points/config";

describe("Credit points configuration", () => {
  it("defines positive point values and daily caps in a single config", () => {
    for (const rule of Object.values(POINTS_CONFIG.rules)) {
      expect(rule.delta).toBeGreaterThan(0);
      expect(rule.dailyCap).toBeGreaterThan(0);
      expect(rule.code.length).toBeGreaterThan(3);
    }
  });

  it("prioritizes verified peer endorsements and document uploads appropriately", () => {
    expect(POINTS_CONFIG.rules.FIRST_VERIFICATION_BONUS.dailyCap).toBe(1);
    expect(POINTS_CONFIG.rules.UPLOAD_VERIFIED_DOCUMENT.delta).toBeGreaterThanOrEqual(
      POINTS_CONFIG.rules.PUBLISH_VERIFIED_ARTICLE.delta
    );
  });
});
