import crypto from "node:crypto";
import { ContactType } from "@prisma/client";
import nodemailer from "nodemailer";

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_OTP_ATTEMPTS = 5;

function getOtpPepper(): string {
  return process.env.OTP_PEPPER || "folio-dev-otp-pepper";
}

export function normalizeContact(raw: string, channel: ContactType): string {
  const trimmed = raw.trim();
  if (channel === "EMAIL") {
    return trimmed.toLowerCase();
  }
  const digits = trimmed.replace(/[^\d+]/g, "");
  return digits.startsWith("+") ? digits : `+${digits}`;
}

export function validateContact(normalized: string, channel: ContactType): boolean {
  if (channel === "EMAIL") {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
  }
  return /^\+[1-9]\d{6,14}$/.test(normalized);
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtpCode(code: string, target: string): string {
  return crypto
    .createHash("sha256")
    .update(`${getOtpPepper()}:${target}:${code}`)
    .digest("hex");
}

export function hashIdentifier(value: string): string {
  return crypto.createHash("sha256").update(`${getOtpPepper()}:${value}`).digest("hex");
}

export function deriveDefaultHandle(target: string, channel: ContactType): string {
  const base =
    channel === "EMAIL"
      ? target.split("@")[0].replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 14) || "scholar"
      : `reader${target.slice(-4)}`;
  const suffix = crypto.createHash("sha256").update(target).digest("hex").slice(0, 4);
  return `${base}_${suffix}`;
}

export function getOtpExpiryDate(): Date {
  return new Date(Date.now() + OTP_TTL_MS);
}

/**
 * Delivers OTP via configured SMTP (nodemailer) or Twilio SMS, falling back to
 * server logs in local development.
 */
export async function deliverOtp(params: {
  target: string;
  channel: ContactType;
  code: string;
}): Promise<{ devPreviewCode?: string }> {
  const { target, channel, code } = params;
  const appName = process.env.NEXT_PUBLIC_APP_NAME || "Folio";

  if (channel === "EMAIL" && process.env.SMTP_HOST && process.env.SMTP_USER) {
    const port = parseInt(process.env.SMTP_PORT || "587", 10);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS || "",
      },
    });

    await transporter.sendMail({
      from: process.env.SMTP_FROM || `noreply@folio.local`,
      to: target,
      subject: `Your ${appName} verification code: ${code}`,
      text: `Your ${appName} one-time verification code is ${code}. It expires in 10 minutes.`,
      html: `<p>Your <strong>${appName}</strong> one-time verification code is <strong style="font-size:18px;letter-spacing:2px;">${code}</strong>.</p><p>This code expires in 10 minutes.</p>`,
    });
  } else if (channel === "PHONE" && process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const token = process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_FROM_NUMBER || "";
    const body = new URLSearchParams({
      To: target,
      From: from,
      Body: `Your ${appName} verification code is ${code}. Expires in 10 minutes.`,
    });
    await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
  } else {
    console.info(`\n[${appName} OTP] Channel=${channel} Target=${target} Code=${code}\n`);
  }

  if (process.env.DEV_ECHO_OTP === "true") {
    return { devPreviewCode: code };
  }
  return {};
}
