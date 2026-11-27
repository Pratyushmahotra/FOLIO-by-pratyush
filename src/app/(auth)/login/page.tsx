"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BookOpen, Mail, Phone, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";

export default function LoginPage() {
  const router = useRouter();
  const [channel, setChannel] = useState<"EMAIL" | "PHONE">("EMAIL");
  const [contact, setContact] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"REQUEST" | "VERIFY">("REQUEST");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const appName = process.env.NEXT_PUBLIC_APP_NAME || "Folio";

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, contact }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send verification code.");
        return;
      }
      setDevCode(data.devPreviewCode ?? null);
      setStep("VERIFY");
    } catch {
      setError("Network error while requesting code.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          contact,
          code,
          ...(displayName.trim() ? { displayName: displayName.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Verification failed.");
        return;
      }
      router.push(data.isNewUser ? "/settings" : "/");
      router.refresh();
    } catch {
      setError("Network error while verifying code.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <div className="mb-8 w-full max-w-md">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-ink-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {appName}
        </Link>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-md rounded-3xl border border-hairline bg-surface p-8 shadow-card"
      >
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent text-white">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-serif text-2xl font-semibold text-ink">
              Enter the library
            </h1>
            <p className="text-sm text-ink-muted">
              Sign in or create an account with a one-time code.
            </p>
          </div>
        </div>

        {/* Channel switcher */}
        <div
          role="tablist"
          aria-label="Verification method"
          className="mb-6 grid grid-cols-2 rounded-2xl bg-surface-muted p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={channel === "EMAIL"}
            onClick={() => {
              setChannel("EMAIL");
              setStep("REQUEST");
              setError(null);
            }}
            className={`flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-medium transition-colors ${
              channel === "EMAIL"
                ? "bg-surface text-ink shadow-sm"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <Mail className="h-4 w-4" />
            Email
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={channel === "PHONE"}
            onClick={() => {
              setChannel("PHONE");
              setStep("REQUEST");
              setError(null);
            }}
            className={`flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-medium transition-colors ${
              channel === "PHONE"
                ? "bg-surface text-ink shadow-sm"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            <Phone className="h-4 w-4" />
            Phone
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-2xl border border-bronze/30 bg-bronze-soft px-4 py-3 text-sm text-bronze"
          >
            {error}
          </div>
        )}

        {step === "REQUEST" ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <div>
              <label htmlFor="contact-input" className="mb-1.5 block text-sm font-medium text-ink">
                {channel === "EMAIL" ? "Email address" : "Phone number (with country code)"}
              </label>
              <input
                id="contact-input"
                type={channel === "EMAIL" ? "email" : "tel"}
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder={channel === "EMAIL" ? "researcher@university.edu" : "+14155551234"}
                className="w-full rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="name-input" className="mb-1.5 block text-sm font-medium text-ink">
                Display name <span className="font-normal text-ink-muted">(for new accounts)</span>
              </label>
              <input
                id="name-input"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Dr. Elena Vance"
                className="w-full rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-pill bg-accent py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {loading ? "Sending code..." : "Send one-time code"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <p className="text-sm text-ink-muted">
              We sent a 6-digit code to <span className="font-medium text-ink">{contact}</span>.
            </p>

            {devCode && (
              <div className="rounded-2xl border border-accent/25 bg-accent-soft px-4 py-3 text-xs text-accent-ink">
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-4 w-4" />
                  Local Development OTP Preview
                </div>
                <p className="mt-1">
                  Your one-time code is{" "}
                  <button
                    type="button"
                    onClick={() => setCode(devCode)}
                    className="font-mono text-sm font-bold underline"
                  >
                    {devCode}
                  </button>{" "}
                  (click to fill).
                </p>
              </div>
            )}

            <div>
              <label htmlFor="otp-input" className="mb-1.5 block text-sm font-medium text-ink">
                6-digit verification code
              </label>
              <input
                id="otp-input"
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className="w-full rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-center font-mono text-lg tracking-widest text-ink focus:border-accent focus:bg-surface focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="w-full rounded-pill bg-accent py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {loading ? "Verifying..." : "Verify & continue"}
            </button>

            <button
              type="button"
              onClick={() => {
                setStep("REQUEST");
                setCode("");
                setError(null);
              }}
              className="w-full text-center text-xs text-ink-muted underline hover:text-ink"
            >
              Use a different email or phone
            </button>
          </form>
        )}
      </motion.div>
    </div>
  );
}
