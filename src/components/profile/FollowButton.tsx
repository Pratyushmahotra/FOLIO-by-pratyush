"use client";

import React, { useState } from "react";
import { UserCheck, UserPlus } from "lucide-react";

export function FollowButton({
  kind,
  targetId,
  initialFollowing,
}: {
  kind: "USER" | "CATEGORY" | "TAG" | "BOARD";
  targetId: string;
  initialFollowing: boolean;
}) {
  const [following, setFollowing] = useState(initialFollowing);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    try {
      const res = await fetch("/api/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, targetId }),
      });
      if (res.ok) {
        const d = await res.json();
        setFollowing(Boolean(d.following));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={toggle}
      className={`inline-flex items-center gap-1.5 rounded-pill px-4 py-2 text-xs font-medium transition-colors ${
        following
          ? "border border-hairline bg-canvas text-ink hover:bg-surface-muted"
          : "bg-accent text-white hover:opacity-90"
      }`}
    >
      {following ? <UserCheck className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
      {following ? "Following" : "Follow"}
    </button>
  );
}
