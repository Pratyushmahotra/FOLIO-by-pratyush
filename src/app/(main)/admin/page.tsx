"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Flag, Shield, Users, X } from "lucide-react";

interface VerifItem {
  id: string;
  institutionalEmail: string | null;
  orcidUrl: string | null;
  scholarUrl: string | null;
  linkedinUrl: string | null;
  notes: string;
  status: string;
  user: {
    id: string;
    handle: string;
    role: string;
    profile: { displayName: string; institution: string; profession: string } | null;
  };
}

interface ReportItem {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  details: string;
  status: string;
  reporter: { handle: string; profile: { displayName: string } | null };
}

interface MemberItem {
  id: string;
  handle: string;
  role: "USER" | "VERIFIED" | "REVIEWER" | "MODERATOR" | "ADMIN";
  profile: { displayName: string; institution: string; pointsTotal: number } | null;
}

export default function AdminPanelPage() {
  const router = useRouter();
  const [verifications, setVerifications] = useState<VerifItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [users, setUsers] = useState<MemberItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/admin/overview");
    if (res.status === 401) {
      router.push("/login");
      return;
    }
    if (res.status === 403) {
      setError("Reviewer, Moderator, or Admin role is required to access this panel.");
      setLoading(false);
      return;
    }
    const d = await res.json();
    setVerifications(d.verifications || []);
    setReports(d.reports || []);
    setUsers(d.users || []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function decideVerification(id: string, decision: "APPROVED" | "REJECTED") {
    const note = decision === "REJECTED" ? window.prompt("Optional review note:") || "" : "";
    await fetch(`/api/admin/verifications/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, reviewNote: note }),
    });
    load();
  }

  async function resolveReport(id: string, status: "RESOLVED" | "DISMISSED") {
    await fetch(`/api/admin/reports/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, resolution: `Marked ${status.toLowerCase()} by moderator.` }),
    });
    load();
  }

  async function updateRole(userId: string, role: MemberItem["role"]) {
    setStatusMsg(null);
    const res = await fetch(`/api/admin/users/${userId}/role`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    const d = await res.json();
    if (!res.ok) {
      setStatusMsg(d.error || "Could not update role.");
      return;
    }
    setStatusMsg(`Updated @${d.user.handle} to ${d.user.role}.`);
    load();
  }

  if (loading) {
    return <div className="py-12 text-center text-sm text-ink-muted">Loading review queues...</div>;
  }

  if (error) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-bronze/30 bg-bronze-soft p-8 text-center text-sm text-bronze">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-ink">Verification & Moderation</h1>
        <p className="text-sm text-ink-muted">
          Review researcher credentials, resolve community reports, and manage member roles.
        </p>
      </div>

      {statusMsg && (
        <div className="rounded-2xl border border-accent/25 bg-accent-soft px-4 py-2.5 text-xs text-accent-ink">
          {statusMsg}
        </div>
      )}

      {/* Verification Queue */}
      <section className="space-y-3 rounded-3xl border border-hairline bg-surface p-6 shadow-card">
        <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-ink">
          <Shield className="h-5 w-5 text-accent" />
          Researcher Verification Queue
        </h2>

        {verifications.length === 0 ? (
          <p className="text-sm text-ink-muted">No verification submissions yet.</p>
        ) : (
          <div className="divide-y divide-hairline">
            {verifications.map((v) => (
              <div key={v.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-semibold text-ink">
                    {v.user.profile?.displayName || `@${v.user.handle}`} (@{v.user.handle}) ·{" "}
                    <span className="rounded-pill bg-surface-muted px-2 py-0.5 text-[11px]">
                      {v.status}
                    </span>
                  </p>
                  <p className="text-ink-muted">
                    {[v.institutionalEmail, v.orcidUrl, v.scholarUrl, v.linkedinUrl]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {v.notes && <p className="text-ink">{v.notes}</p>}
                </div>
                {v.status === "PENDING" && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => decideVerification(v.id, "APPROVED")}
                      className="inline-flex items-center gap-1 rounded-pill bg-accent px-3.5 py-1.5 text-xs font-medium text-white"
                    >
                      <Check className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => decideVerification(v.id, "REJECTED")}
                      className="inline-flex items-center gap-1 rounded-pill border border-bronze/40 px-3.5 py-1.5 text-xs font-medium text-bronze"
                    >
                      <X className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Safety Reports Queue */}
      <section className="space-y-3 rounded-3xl border border-hairline bg-surface p-6 shadow-card">
        <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-ink">
          <Flag className="h-5 w-5 text-bronze" />
          Moderation Reports
        </h2>
        {reports.length === 0 ? (
          <p className="text-sm text-ink-muted">All clear — no active moderation reports.</p>
        ) : (
          <div className="divide-y divide-hairline">
            {reports.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-semibold text-ink">
                    [{r.targetType}] {r.reason} ·{" "}
                    <span className="rounded-pill bg-surface-muted px-2 py-0.5 text-[11px]">
                      {r.status}
                    </span>
                  </p>
                  <p className="text-ink-muted">
                    Reported by @{r.reporter.handle} · Target ID: {r.targetId}
                  </p>
                </div>
                {r.status === "OPEN" && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => resolveReport(r.id, "RESOLVED")}
                      className="rounded-pill bg-accent px-3.5 py-1.5 text-xs font-medium text-white"
                    >
                      Resolve
                    </button>
                    <button
                      type="button"
                      onClick={() => resolveReport(r.id, "DISMISSED")}
                      className="rounded-pill border border-hairline px-3.5 py-1.5 text-xs text-ink"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Member Roles Directory */}
      <section className="space-y-3 rounded-3xl border border-hairline bg-surface p-6 shadow-card">
        <h2 className="flex items-center gap-2 font-serif text-xl font-semibold text-ink">
          <Users className="h-5 w-5 text-accent" />
          Members & Roles
        </h2>
        <div className="divide-y divide-hairline">
          {users.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {u.profile?.displayName || `@${u.handle}`}{" "}
                  <span className="font-normal text-ink-muted">(@{u.handle})</span>
                </p>
                <p className="text-ink-muted">
                  {u.profile?.institution || "Independent"} · {u.profile?.pointsTotal || 0} credits
                </p>
              </div>
              <select
                value={u.role}
                aria-label={`Role for ${u.handle}`}
                onChange={(e) => updateRole(u.id, e.target.value as MemberItem["role"])}
                className="rounded-xl border border-hairline bg-canvas px-3 py-1.5 text-xs font-medium text-ink"
              >
                <option value="USER">USER</option>
                <option value="VERIFIED">VERIFIED</option>
                <option value="REVIEWER">REVIEWER</option>
                <option value="MODERATOR">MODERATOR</option>
                <option value="ADMIN">ADMIN</option>
              </select>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
