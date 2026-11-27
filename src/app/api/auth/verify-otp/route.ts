import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { ContactType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  deriveDefaultHandle,
  hashOtpCode,
  MAX_OTP_ATTEMPTS,
  normalizeContact,
  validateContact,
} from "@/lib/auth/otp";
import { SESSION_COOKIE_NAME, SESSION_MAX_AGE, signSessionToken } from "@/lib/auth/jwt";
import { assertSameOrigin, AuthError, hashSessionToken } from "@/lib/auth/session";

const verifyOtpSchema = z.object({
  channel: z.enum(["EMAIL", "PHONE"]),
  contact: z.string().min(3).max(160),
  code: z.string().regex(/^\d{6}$/, "Code must be 6 digits"),
  displayName: z.string().min(2).max(80).optional(),
});

export async function POST(req: NextRequest) {
  try {
    await assertSameOrigin();
    const json = await req.json();
    const parsed = verifyOtpSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid verification details" }, { status: 400 });
    }

    const channel: ContactType = parsed.data.channel;
    const target = normalizeContact(parsed.data.contact, channel);

    if (!validateContact(target, channel)) {
      return NextResponse.json({ error: "Invalid contact format" }, { status: 400 });
    }

    const challenge = await prisma.otpChallenge.findFirst({
      where: {
        target,
        channel,
        consumedAt: null,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!challenge) {
      return NextResponse.json({ error: "No active code found. Please request a new one." }, { status: 400 });
    }

    if (challenge.expiresAt < new Date()) {
      return NextResponse.json({ error: "Code expired. Please request a new one." }, { status: 400 });
    }

    if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
      return NextResponse.json(
        { error: "Too many failed attempts. Please request a new code." },
        { status: 429 }
      );
    }

    const expectedHash = hashOtpCode(parsed.data.code, target);
    const match = crypto.timingSafeEqual(
      Buffer.from(expectedHash, "hex"),
      Buffer.from(challenge.codeHash, "hex")
    );

    if (!match) {
      await prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      return NextResponse.json({ error: "Incorrect verification code." }, { status: 400 });
    }

    await prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });

    // Find existing user by verified email or phone, or create a new user with a unique derived handle
    let user = await prisma.user.findFirst({
      where: channel === "EMAIL" ? { email: target } : { phone: target },
      include: { profile: true },
    });

    if (user?.deletedAt) {
      return NextResponse.json({ error: "This account has been deactivated." }, { status: 403 });
    }

    let isNewUser = false;
    if (!user) {
      isNewUser = true;
      const baseHandle = deriveDefaultHandle(target, channel);
      const existingHandle = await prisma.user.findUnique({ where: { handle: baseHandle } });
      const handle = existingHandle
        ? `${baseHandle}_${crypto.randomBytes(2).toString("hex")}`
        : baseHandle;
      const fallbackName =
        parsed.data.displayName?.trim() ||
        (channel === "EMAIL" ? target.split("@")[0] : `Reader ${target.slice(-4)}`);

      user = await prisma.user.create({
        data: {
          handle,
          email: channel === "EMAIL" ? target : null,
          phone: channel === "PHONE" ? target : null,
          primaryContactType: channel,
          profile: {
            create: {
              displayName: fallbackName,
            },
          },
        },
        include: { profile: true },
      });
    }

    const sessionId = crypto.randomUUID();
    const token = await signSessionToken({
      sub: user.id,
      sid: sessionId,
      role: user.role,
    });

    await prisma.session.create({
      data: {
        id: sessionId,
        userId: user.id,
        tokenHash: hashSessionToken(token),
        userAgent: req.headers.get("user-agent")?.slice(0, 255) ?? null,
        expiresAt: new Date(Date.now() + SESSION_MAX_AGE * 1000),
      },
    });

    const res = NextResponse.json({
      ok: true,
      isNewUser,
      user: {
        id: user.id,
        handle: user.handle,
        role: user.role,
        displayName: user.profile?.displayName ?? user.handle,
      },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });

    return res;
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("verify-otp error:", err);
    return NextResponse.json({ error: "Failed to verify code" }, { status: 500 });
  }
}
