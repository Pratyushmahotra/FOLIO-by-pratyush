import { describe, expect, it, beforeEach } from "vitest";
import {
  deriveDefaultHandle,
  hashOtpCode,
  normalizeContact,
  validateContact,
} from "@/lib/auth/otp";
import { checkRateLimit, resetRateLimitForTests } from "@/lib/auth/rate-limit";
import { signSessionToken, verifySessionToken } from "@/lib/auth/jwt";

describe("Auth OTP and JWT primitives", () => {
  beforeEach(() => {
    resetRateLimitForTests();
  });

  it("normalizes and validates email and phone contacts", () => {
    const email = normalizeContact("  Scholar@MIT.EDU ", "EMAIL");
    expect(email).toBe("scholar@mit.edu");
    expect(validateContact(email, "EMAIL")).toBe(true);
    expect(validateContact("invalid-email", "EMAIL")).toBe(false);

    const phone = normalizeContact("+1 (415) 555-0199", "PHONE");
    expect(phone).toBe("+14155550199");
    expect(validateContact(phone, "PHONE")).toBe(true);
    expect(validateContact("+123", "PHONE")).toBe(false);
  });

  it("hashes OTP deterministically per target and code", () => {
    const h1 = hashOtpCode("123456", "a@b.com");
    const h2 = hashOtpCode("123456", "a@b.com");
    const h3 = hashOtpCode("654321", "a@b.com");
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toHaveLength(64);
  });

  it("derives stable unique handles from verified contacts", () => {
    const h1 = deriveDefaultHandle("elena.vance@ox.ac.uk", "EMAIL");
    const h2 = deriveDefaultHandle("elena.vance@ox.ac.uk", "EMAIL");
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^elenavance_[a-f0-9]{4}$/);
  });

  it("enforces sliding-window rate limits", () => {
    const base = 1_000_000;
    for (let i = 0; i < 3; i++) {
      expect(checkRateLimit("otp:test", 3, 60_000, base + i * 100).allowed).toBe(true);
    }
    const blocked = checkRateLimit("otp:test", 3, 60_000, base + 500);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // After window passes, requests succeed again
    expect(checkRateLimit("otp:test", 3, 60_000, base + 61_000).allowed).toBe(true);
  });

  it("signs and verifies JWT session tokens", async () => {
    const token = await signSessionToken({ sub: "user_1", sid: "sess_1", role: "VERIFIED" });
    const verified = await verifySessionToken(token);
    expect(verified).toEqual({ sub: "user_1", sid: "sess_1", role: "VERIFIED" });
    expect(await verifySessionToken("bad.token.value")).toBeNull();
  });
});
