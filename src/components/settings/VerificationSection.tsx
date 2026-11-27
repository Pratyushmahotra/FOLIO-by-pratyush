"use client";

import React, { useEffect, useState } from "react";
import { BadgeCheck, Clock, Upload } from "lucide-react";

interface VerifReq {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  institutionalEmail: string | null;
  orcidUrl: string | null;
  reviewNote: string | null;
  createdAt: string;
}

export function VerificationSection() {
  const [requests, setRequests] = useState<VerifReq[]>([]);
  const [institutionalEmail, setInstitutionalEmail] = useState("");
  const [orcidUrl, setOrcidUrl] = useState("");
  const [scholarUrl, setScholarUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [credentialFileKey, setCredentialFileKey] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/verification")
      .then((r) => r.json())
      .then((d) => setRequests(d.requests || []))
      .catch(() => undefined);
  }, []);

  async function uploadCredential(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("scope", "credential");
    const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (res.ok) {
      setCredentialFileKey(data.key);
      setMsg(`Uploaded credential: ${file.name}`);
    } else {
      setErr(data.error || "Credential upload failed.");
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setMsg(null);
    setErr(null);
    try {
      const res = await fetch("/api/verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          institutionalEmail,
          orcidUrl,
          scholarUrl,
          linkedinUrl,
          credentialFileKey: credentialFileKey || undefined,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || "Failed to submit.");
        return;
      }
      setRequests((prev) => [data.request, ...prev]);
      setMsg("Verification request submitted for reviewer approval.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-3xl border border-hairline bg-surface p-6 shadow-card sm:p-8">
      <div className="flex items-center gap-2">
        <BadgeCheck className="h-5 w-5 text-accent" />
        <h2 className="font-serif text-xl font-semibold text-ink">
          Researcher & Professional Verification
        </h2>
      </div>
      <p className="mt-1 text-sm text-ink-muted">
        Verified authors receive a credibility badge and earn credit points for publications,
        documents, and peer endorsements.
      </p>

      {requests.length > 0 && (
        <div className="mt-4 space-y-2">
          {requests.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-xs"
            >
              <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                <Clock className="h-3.5 w-3.5 text-accent" />
                Status: {r.status}
                {r.reviewNote ? ` — ${r.reviewNote}` : ""}
              </span>
              <span className="text-ink-muted">{new Date(r.createdAt).toLocaleDateString()}</span>
            </div>
          ))}
        </div>
      )}

      {msg && <div className="mt-4 rounded-xl bg-accent-soft px-3 py-2 text-xs text-accent-ink">{msg}</div>}
      {err && <div className="mt-4 rounded-xl bg-bronze-soft px-3 py-2 text-xs text-bronze">{err}</div>}

      <form onSubmit={handleSubmit} className="mt-5 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="email"
            value={institutionalEmail}
            onChange={(e) => setInstitutionalEmail(e.target.value)}
            placeholder="Institutional email (.edu / .ac.uk / lab)"
            className="rounded-2xl border border-hairline bg-canvas px-3.5 py-2 text-xs text-ink"
          />
          <input
            type="url"
            value={orcidUrl}
            onChange={(e) => setOrcidUrl(e.target.value)}
            placeholder="ORCID URL (https://orcid.org/...)"
            className="rounded-2xl border border-hairline bg-canvas px-3.5 py-2 text-xs text-ink"
          />
          <input
            type="url"
            value={scholarUrl}
            onChange={(e) => setScholarUrl(e.target.value)}
            placeholder="Google Scholar profile URL"
            className="rounded-2xl border border-hairline bg-canvas px-3.5 py-2 text-xs text-ink"
          />
          <input
            type="url"
            value={linkedinUrl}
            onChange={(e) => setLinkedinUrl(e.target.value)}
            placeholder="LinkedIn profile URL"
            className="rounded-2xl border border-hairline bg-canvas px-3.5 py-2 text-xs text-ink"
          />
        </div>

        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Brief note on your affiliation or published work..."
          className="w-full rounded-2xl border border-hairline bg-canvas px-3.5 py-2 text-xs text-ink"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-pill border border-hairline bg-canvas px-3.5 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted">
            <Upload className="h-3.5 w-3.5" />
            {credentialFileKey ? "Credential attached" : "Upload faculty/student ID (optional)"}
            <input type="file" onChange={uploadCredential} className="sr-only" />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="rounded-pill bg-accent px-5 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? "Submitting..." : "Submit for verification"}
          </button>
        </div>
      </form>
    </section>
  );
}
