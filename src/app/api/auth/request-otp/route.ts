import { NextRequest, NextResponse } from "next/server";
import { ContactType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  deliverOtp,
  generateOtpCode,
  getOtpExpiryDate,
  hashIdentifier,
  hashOtpCode,
  normalizeContact,
  validateContact,
} from "@/lib/auth/otp";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { assertSameOrigin, AuthError } from "@/lib/auth/session";

const requestOtpSchema = z.object({
  channel: z.enum(["EMAIL", "PHONE"]),
  contact: z.string().min(3).max(160),
});

export async function POST(req: NextRequest) {
  try {
    await assertSameOrigin();
    const json = await req.json();
    const parsed = requestOtpSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid contact input" }, { status: 400 });
    }

    const channel: ContactType = parsed.data.channel;
    const target = normalizeContact(parsed.data.contact, channel);

    if (!validateContact(target, channel)) {
      return NextResponse.json(
        {
          error:
            channel === "EMAIL"
              ? "Please enter a valid email address."
              : "Please enter a valid phone number with country code (e.g. +14155551234).",
        },
        { status: 400 }
      );
    }

    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "127.0.0.1";
    const ipHash = hashIdentifier(clientIp);

    // Rate limit: max 5 OTPs per target per 15 minutes, max 15 per IP per 15 minutes
    const targetLimit = checkRateLimit(`otp:target:${channel}:${target}`, 5, 15 * 60 * 1000);
    if (!targetLimit.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${targetLimit.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const ipLimit = checkRateLimit(`otp:ip:${ipHash}`, 15, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: `Rate limit exceeded. Try again in ${ipLimit.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const code = generateOtpCode();
    const codeHash = hashOtpCode(code, target);

    await prisma.otpChallenge.create({
      data: {
        target,
        channel,
        codeHash,
        ipHash,
        expiresAt: getOtpExpiryDate(),
      },
    });

    const delivery = await deliverOtp({ target, channel, code });

    return NextResponse.json({
      ok: true,
      target,
      channel,
      expiresInSeconds: 600,
      ...(delivery.devPreviewCode ? { devPreviewCode: delivery.devPreviewCode } : {}),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("request-otp error:", err);
    return NextResponse.json({ error: "Failed to issue verification code" }, { status: 500 });
  }
}
