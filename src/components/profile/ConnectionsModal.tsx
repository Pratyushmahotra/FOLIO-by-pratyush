"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BadgeCheck, Users, X } from "lucide-react";

interface MemberSummary {
  id: string;
  handle: string;
  role: string;
  profile: {
    displayName: string;
    institution: string;
    profession: string;
  } | null;
}

export function ProfileConnectionsTrigger({
  handle,
  followersCount,
  followingCount,
}: {
  handle: string;
  followersCount: number;
  followingCount: number;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"followers" | "following">("followers");
  const [followers, setFollowers] = useState<MemberSummary[]>([]);
  const [following, setFollowing] = useState<MemberSummary[]>([]);
  const [loading, setLoading] = useState(false);

  async function openModal(initialTab: "followers" | "following") {
    setTab(initialTab);
    setOpen(true);
    setLoading(true);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(handle)}/connections`);
      if (res.ok) {
        const d = await res.json();
        setFollowers(d.followers || []);
        setFollowing(d.following || []);
      }
    } finally {
      setLoading(false);
    }
  }

  const list = tab === "followers" ? followers : following;

  return (
    <>
      <button
        type="button"
        onClick={() => openModal("followers")}
        className="hover:text-ink hover:underline"
      >
        <strong className="text-ink">{followersCount}</strong> followers
      </button>
      <button
        type="button"
        onClick={() => openModal("following")}
        className="hover:text-ink hover:underline"
      >
        <strong className="text-ink">{followingCount}</strong> following
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Followers and following"
        >
          <div className="w-full max-w-md rounded-3xl border border-hairline bg-surface p-6 shadow-card-hover">
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-accent" />
                <h2 className="font-serif text-xl font-semibold text-ink">Connections</h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="rounded-full p-1 text-ink-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 rounded-2xl bg-surface-muted p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => setTab("followers")}
                className={`rounded-xl py-1.5 ${
                  tab === "followers" ? "bg-surface text-ink shadow-sm" : "text-ink-muted"
                }`}
              >
                Followers ({followersCount})
              </button>
              <button
                type="button"
                onClick={() => setTab("following")}
                className={`rounded-xl py-1.5 ${
                  tab === "following" ? "bg-surface text-ink shadow-sm" : "text-ink-muted"
                }`}
              >
                Following ({followingCount})
              </button>
            </div>

            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
              {loading ? (
                <p className="py-8 text-center text-xs text-ink-muted">Loading connections...</p>
              ) : list.length === 0 ? (
                <p className="py-8 text-center text-xs text-ink-muted">No members here yet.</p>
              ) : (
                list.map((m) => (
                  <Link
                    key={m.id}
                    href={`/profile/${m.handle}`}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between rounded-2xl border border-hairline bg-canvas px-3.5 py-2.5 hover:bg-surface-muted"
                  >
                    <div>
                      <p className="flex items-center gap-1.5 text-sm font-medium text-ink">
                        {m.profile?.displayName || `@${m.handle}`}
                        {["VERIFIED", "REVIEWER", "MODERATOR", "ADMIN"].includes(m.role) && (
                          <BadgeCheck className="h-3.5 w-3.5 text-accent" />
                        )}
                      </p>
                      <p className="text-xs text-ink-muted">
                        @{m.handle}
                        {m.profile?.institution ? ` · ${m.profile.institution}` : ""}
                      </p>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
