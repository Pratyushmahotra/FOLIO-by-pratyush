"use client";

import React, { useEffect, useState } from "react";
import { Bookmark, Check, Lock, Plus, X } from "lucide-react";

interface BoardSummary {
  id: string;
  title: string;
  visibility: "PUBLIC" | "PRIVATE";
  items: Array<{ articleId: string }>;
}

export function SaveToBoardModal({
  open,
  onClose,
  articleId,
  articleTitle,
}: {
  open: boolean;
  onClose: () => void;
  articleId: string;
  articleTitle: string;
}) {
  const [boards, setBoards] = useState<BoardSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [visibility, setVisibility] = useState<"PUBLIC" | "PRIVATE">("PUBLIC");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    fetch("/api/boards?mine=true")
      .then((r) => r.json())
      .then((d) => setBoards(d.boards || []))
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  async function toggleSave(boardId: string) {
    setError(null);
    const res = await fetch(`/api/boards/${boardId}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ articleId }),
    });
    if (res.status === 401) {
      setError("Please sign in to save articles to boards.");
      return;
    }
    const data = await res.json();
    if (res.ok) {
      setBoards((prev) =>
        prev.map((b) => {
          if (b.id !== boardId) return b;
          const has = b.items.some((i) => i.articleId === articleId);
          return {
            ...b,
            items: data.saved
              ? has
                ? b.items
                : [...b.items, { articleId }]
              : b.items.filter((i) => i.articleId !== articleId),
          };
        })
      );
    }
  }

  async function handleCreateBoard(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setError(null);
    const res = await fetch("/api/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newTitle.trim(), visibility }),
    });
    if (res.status === 401) {
      setError("Please sign in to create a board.");
      return;
    }
    const data = await res.json();
    if (res.ok && data.board) {
      await fetch(`/api/boards/${data.board.id}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ articleId }),
      });
      setBoards((prev) => [
        { id: data.board.id, title: data.board.title, visibility: data.board.visibility, items: [{ articleId }] },
        ...prev,
      ]);
      setNewTitle("");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Save to reading board"
    >
      <div className="w-full max-w-md rounded-3xl border border-hairline bg-surface p-6 shadow-card-hover">
        <div className="flex items-start justify-between gap-2 border-b border-hairline pb-3">
          <div>
            <h2 className="font-serif text-xl font-semibold text-ink">Save to board</h2>
            <p className="line-clamp-1 text-xs text-ink-muted">{articleTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5 text-ink-muted hover:bg-surface-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-xl bg-bronze-soft px-3 py-2 text-xs text-bronze">{error}</div>
        )}

        <div className="mt-4 max-h-56 space-y-2 overflow-y-auto">
          {loading ? (
            <p className="py-4 text-center text-xs text-ink-muted">Loading your boards...</p>
          ) : boards.length === 0 ? (
            <p className="py-4 text-center text-xs text-ink-muted">
              No boards yet — create your first curated collection below.
            </p>
          ) : (
            boards.map((board) => {
              const saved = board.items.some((i) => i.articleId === articleId);
              return (
                <button
                  key={board.id}
                  type="button"
                  onClick={() => toggleSave(board.id)}
                  className="flex w-full items-center justify-between rounded-2xl border border-hairline bg-canvas px-4 py-2.5 text-left text-sm transition-colors hover:bg-surface-muted"
                >
                  <span className="flex items-center gap-2 font-medium text-ink">
                    <Bookmark className="h-4 w-4 text-accent" />
                    {board.title}
                    {board.visibility === "PRIVATE" && (
                      <Lock className="h-3 w-3 text-ink-muted" aria-label="Private board" />
                    )}
                  </span>
                  <span
                    className={`rounded-pill px-2.5 py-0.5 text-xs font-medium ${
                      saved ? "bg-accent text-white" : "bg-surface-muted text-ink-muted"
                    }`}
                  >
                    {saved ? (
                      <span className="inline-flex items-center gap-1">
                        <Check className="h-3 w-3" /> Saved
                      </span>
                    ) : (
                      "Save"
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <form onSubmit={handleCreateBoard} className="mt-4 space-y-2.5 border-t border-hairline pt-4">
          <p className="text-xs font-medium text-ink">Create a new board</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Urban Ecology Papers"
              className="flex-1 rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink focus:border-accent focus:outline-none"
            />
            <select
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as "PUBLIC" | "PRIVATE")}
              aria-label="Board visibility"
              className="rounded-xl border border-hairline bg-canvas px-2.5 py-2 text-xs text-ink"
            >
              <option value="PUBLIC">Public</option>
              <option value="PRIVATE">Private</option>
            </select>
          </div>
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-pill bg-accent py-2 text-xs font-medium text-white hover:opacity-90"
          >
            <Plus className="h-3.5 w-3.5" />
            Create & pin
          </button>
        </form>
      </div>
    </div>
  );
}
