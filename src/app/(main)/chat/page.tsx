"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { io, type Socket } from "socket.io-client";
import {
  AlertTriangle,
  Ban,
  Bookmark,
  BookOpen,
  Check,
  CheckCheck,
  Flag,
  MessageCirclePlus,
  Paperclip,
  Send,
  Shield,
  Smile,
  Users,
  VolumeX,
  X,
} from "lucide-react";
import { formatRelativeDate } from "@/lib/utils";

interface Participant {
  userId: string;
  lastReadAt: string;
  user: {
    id: string;
    handle: string;
    role: string;
    profile: { displayName: string; institution: string } | null;
  };
}

interface ConversationSummary {
  id: string;
  type: "DIRECT" | "GROUP" | "TOPIC_CIRCLE";
  title: string | null;
  description: string | null;
  article: { id: string; slug: string; title: string } | null;
  participants: Participant[];
  messages: Array<{ body: string; createdAt: string }>;
}

interface AttachmentItem {
  name: string;
  url: string;
  mimeType: string;
}

interface MessageItem {
  id: string;
  body: string;
  flaggedLinks: boolean;
  createdAt: string;
  senderId: string;
  attachmentsJson?: AttachmentItem[];
  sender: {
    id: string;
    handle: string;
    profile: { displayName: string } | null;
  };
  sharedArticle: { id: string; slug: string; title: string; readingTimeMin: number } | null;
  sharedBoard: { id: string; title: string } | null;
  reactions: Array<{ id: string; userId: string; emoji: string }>;
}

interface MessageReq {
  id: string;
  conversationId: string;
  sender: {
    id: string;
    handle: string;
    profile: { displayName: string; institution: string } | null;
  };
  conversation: {
    messages: Array<{ body: string }>;
  };
}

function ChatPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [meId, setMeId] = useState<string>("");
  const [meHandle, setMeHandle] = useState<string>("");
  const [tab, setTab] = useState<"INBOX" | "REQUESTS" | "CIRCLES">("INBOX");
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [requests, setRequests] = useState<MessageReq[]>([]);
  const [circles, setCircles] = useState<
    Array<{
      id: string;
      title: string | null;
      description: string | null;
      _count: { participants: number; messages: number };
    }>
  >([]);
  const [myBoards, setMyBoards] = useState<Array<{ id: string; title: string }>>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [composer, setComposer] = useState("");
  const [shareSlug, setShareSlug] = useState("");
  const [shareBoardId, setShareBoardId] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<AttachmentItem[]>([]);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [socketRef, setSocketRef] = useState<Socket | null>(null);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newType, setNewType] = useState<"DIRECT" | "GROUP" | "TOPIC_CIRCLE">("DIRECT");
  const [recipientHandle, setRecipientHandle] = useState(searchParams.get("dm") || "");
  const [groupTitle, setGroupTitle] = useState("");
  const [groupHandles, setGroupHandles] = useState("");
  const [initialMsg, setInitialMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadInbox = useCallback(async () => {
    const res = await fetch("/api/chat/conversations");
    if (res.status === 401) {
      router.push("/login");
      return;
    }
    const d = await res.json();
    setConversations(d.conversations || []);
    setRequests(d.messageRequests || []);
    setCircles(d.topicCircles || []);
    if (d.conversations?.[0]?.id) {
      setSelectedId((prev) => prev ?? d.conversations[0].id);
    }
  }, [router]);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (!d.user) {
          router.push("/login");
          return;
        }
        setMeId(d.user.id);
        setMeHandle(d.user.handle);
      });
    fetch("/api/boards?mine=true")
      .then((r) => r.json())
      .then((d) => setMyBoards(d.boards || []))
      .catch(() => undefined);
    loadInbox();
    if (searchParams.get("dm")) {
      setNewChatOpen(true);
    }
  }, [loadInbox, router, searchParams]);

  useEffect(() => {
    if (!meId) return;
    const s = io({ path: "/api/socket" });
    s.on("connect", () => {
      s.emit("join:user", meId);
      if (selectedId) s.emit("join:conversation", selectedId);
    });
    s.on("chat:message", (msg: MessageItem & { conversationId?: string }) => {
      if (msg.conversationId === selectedId) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
      loadInbox();
    });
    s.on("chat:typing", (payload: { conversationId: string; handle: string }) => {
      if (payload.conversationId === selectedId && payload.handle !== meHandle) {
        setTypingUser(payload.handle);
        setTimeout(() => setTypingUser(null), 2000);
      }
    });
    setSocketRef(s);
    return () => {
      s.disconnect();
    };
  }, [meId, meHandle, selectedId, loadInbox]);

  useEffect(() => {
    if (!selectedId) return;
    fetch(`/api/chat/conversations/${selectedId}/messages`)
      .then((r) => r.json())
      .then((d) => {
        setMessages(d.messages || []);
        setParticipants(d.conversation?.participants || []);
        loadInbox();
      });
    socketRef?.emit("join:conversation", selectedId);
  }, [selectedId, socketRef, loadInbox]);

  const activeConv = conversations.find((c) => c.id === selectedId) || null;
  const otherParticipant = activeConv?.participants.find((p) => p.userId !== meId);

  function convDisplayName(c: ConversationSummary) {
    if (c.title) return c.title;
    const other = c.participants.find((p) => p.userId !== meId);
    return other?.user.profile?.displayName || `@${other?.user.handle || "member"}`;
  }

  function isMessageSeen(msg: MessageItem): boolean {
    if (msg.senderId !== meId) return false;
    const msgTime = new Date(msg.createdAt).getTime();
    return participants.some(
      (p) => p.userId !== meId && new Date(p.lastReadAt).getTime() >= msgTime
    );
  }

  async function handleAttachFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusMsg(null);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("scope", "chat");
    const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(data.error || "File upload failed.");
      return;
    }
    setPendingAttachments((prev) => [
      ...prev,
      { name: data.originalName || file.name, url: data.url, mimeType: data.mimeType },
    ]);
    e.target.value = "";
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (
      !selectedId ||
      (!composer.trim() && !shareSlug.trim() && !shareBoardId && pendingAttachments.length === 0)
    ) {
      return;
    }
    setStatusMsg(null);

    let sharedArticleId: string | undefined;
    if (shareSlug.trim()) {
      const aRes = await fetch(`/api/articles/${encodeURIComponent(shareSlug.trim())}`);
      if (aRes.ok) {
        const aData = await aRes.json();
        sharedArticleId = aData.article?.id;
      }
    }

    const res = await fetch(`/api/chat/conversations/${selectedId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        body: composer.trim(),
        ...(sharedArticleId ? { sharedArticleId } : {}),
        ...(shareBoardId ? { sharedBoardId: shareBoardId } : {}),
        ...(pendingAttachments.length > 0 ? { attachments: pendingAttachments } : {}),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setStatusMsg(d.error || "Message not sent.");
      return;
    }
    setComposer("");
    setShareSlug("");
    setShareBoardId("");
    setPendingAttachments([]);
    setMessages((prev) => (prev.some((m) => m.id === d.message.id) ? prev : [...prev, d.message]));
  }

  async function handleRequestAction(reqId: string, action: "ACCEPTED" | "IGNORED" | "BLOCKED") {
    await fetch(`/api/chat/requests/${reqId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    await loadInbox();
  }

  async function handleCreateConversation(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    const res = await fetch("/api/chat/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: newType,
        recipientHandle: newType === "DIRECT" ? recipientHandle : undefined,
        title: newType !== "DIRECT" ? groupTitle : undefined,
        participantHandles:
          newType !== "DIRECT"
            ? groupHandles
                .split(",")
                .map((h) => h.trim())
                .filter(Boolean)
            : undefined,
        initialMessage: initialMsg,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setStatusMsg(d.error || "Could not start conversation.");
      return;
    }
    setNewChatOpen(false);
    setInitialMsg("");
    setSelectedId(d.conversation.id);
    if (d.requiresRequest) {
      setStatusMsg("Sent as a Message Request since this member does not follow you yet.");
    }
    await loadInbox();
  }

  async function handleSafety(action: "BLOCK" | "MUTE", targetUserId: string) {
    await fetch("/api/chat/safety", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, targetUserId }),
    });
    setStatusMsg(action === "BLOCK" ? "Member blocked." : "Member muted.");
    loadInbox();
  }

  async function handleReportConversation(targetId: string) {
    const reason = window.prompt("Reason for reporting:");
    if (!reason) return;
    await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetType: "USER", targetId, reason }),
    });
    setStatusMsg("Report filed with moderators.");
  }

  async function handleReact(messageId: string, emoji: string) {
    await fetch("/api/chat/safety", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "REACT", messageId, emoji }),
    });
    const res = await fetch(`/api/chat/conversations/${selectedId}/messages`);
    const d = await res.json();
    if (d.messages) setMessages(d.messages);
  }

  return (
    <div className="grid min-h-[75vh] overflow-hidden rounded-3xl border border-hairline bg-surface shadow-card lg:grid-cols-12">
      <aside className="flex flex-col border-b border-hairline lg:col-span-4 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between border-b border-hairline p-4">
          <h1 className="font-serif text-xl font-semibold text-ink">Discussions & Circles</h1>
          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            className="inline-flex items-center gap-1 rounded-pill bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
          >
            <MessageCirclePlus className="h-3.5 w-3.5" />
            New
          </button>
        </div>

        <div className="grid grid-cols-3 border-b border-hairline bg-surface-muted/50 p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => setTab("INBOX")}
            className={`rounded-xl py-1.5 ${tab === "INBOX" ? "bg-surface text-ink shadow-sm" : "text-ink-muted"}`}
          >
            Inbox ({conversations.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("REQUESTS")}
            className={`rounded-xl py-1.5 ${tab === "REQUESTS" ? "bg-surface text-ink shadow-sm" : "text-ink-muted"}`}
          >
            Requests ({requests.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("CIRCLES")}
            className={`rounded-xl py-1.5 ${tab === "CIRCLES" ? "bg-surface text-ink shadow-sm" : "text-ink-muted"}`}
          >
            Circles ({circles.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {tab === "INBOX" &&
            (conversations.length === 0 ? (
              <p className="p-6 text-center text-xs text-ink-muted">
                No conversations yet. Message any scholar or join a reading circle.
              </p>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`mb-1 w-full rounded-2xl px-3.5 py-3 text-left transition-colors ${
                    selectedId === c.id ? "bg-accent-soft/70" : "hover:bg-surface-muted"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm font-semibold text-ink">
                      {convDisplayName(c)}
                    </span>
                    <span className="text-[10px] uppercase tracking-wider text-ink-muted">
                      {c.type === "TOPIC_CIRCLE" ? "Circle" : c.type === "GROUP" ? "Group" : ""}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-ink-muted">
                    {c.messages[0]?.body || "Open conversation"}
                  </p>
                </button>
              ))
            ))}

          {tab === "REQUESTS" &&
            (requests.length === 0 ? (
              <p className="p-6 text-center text-xs text-ink-muted">No pending message requests.</p>
            ) : (
              requests.map((r) => (
                <div
                  key={r.id}
                  className="mb-2 space-y-2 rounded-2xl border border-hairline bg-canvas p-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {r.sender.profile?.displayName || `@${r.sender.handle}`}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {r.conversation.messages[0]?.body || "Wants to start a conversation"}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRequestAction(r.id, "ACCEPTED")}
                      className="inline-flex items-center gap-1 rounded-pill bg-accent px-3 py-1 text-[11px] font-medium text-white"
                    >
                      <Check className="h-3 w-3" /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRequestAction(r.id, "IGNORED")}
                      className="rounded-pill border border-hairline px-3 py-1 text-[11px] text-ink"
                    >
                      Ignore
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRequestAction(r.id, "BLOCKED")}
                      className="rounded-pill px-2.5 py-1 text-[11px] text-bronze hover:bg-bronze-soft"
                    >
                      Block
                    </button>
                  </div>
                </div>
              ))
            ))}

          {tab === "CIRCLES" &&
            circles.map((circle) => (
              <button
                key={circle.id}
                type="button"
                onClick={() => {
                  setSelectedId(circle.id);
                  setTab("INBOX");
                }}
                className="mb-1.5 w-full rounded-2xl border border-hairline bg-canvas p-3 text-left hover:bg-surface-muted"
              >
                <div className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                  <Users className="h-3.5 w-3.5 text-accent" />
                  {circle.title || "Reading Circle"}
                </div>
                <p className="mt-1 text-[11px] text-ink-muted">
                  {circle._count.participants}{" "}
                  {circle._count.participants === 1 ? "member" : "members"} ·{" "}
                  {circle._count.messages}{" "}
                  {circle._count.messages === 1 ? "message" : "messages"}
                </p>
              </button>
            ))}
        </div>
      </aside>

      <section className="flex flex-col lg:col-span-8">
        {statusMsg && (
          <div className="border-b border-hairline bg-accent-soft px-4 py-2 text-xs text-accent-ink">
            {statusMsg}
          </div>
        )}

        {activeConv ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-3.5">
              <div>
                <h2 className="font-serif text-lg font-semibold text-ink">
                  {convDisplayName(activeConv)}
                </h2>
                <p className="text-xs text-ink-muted">
                  {activeConv.article
                    ? `Reading circle for "${activeConv.article.title}"`
                    : `${activeConv.participants.length} participants`}
                  {typingUser ? ` · @${typingUser} is typing...` : ""}
                </p>
              </div>
              {otherParticipant && activeConv.type === "DIRECT" && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSafety("MUTE", otherParticipant.userId)}
                    className="rounded-pill border border-hairline px-2.5 py-1 text-[11px] text-ink-muted hover:text-ink"
                  >
                    <VolumeX className="mr-1 inline h-3 w-3" />
                    Mute
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSafety("BLOCK", otherParticipant.userId)}
                    className="rounded-pill border border-hairline px-2.5 py-1 text-[11px] text-bronze hover:bg-bronze-soft"
                  >
                    <Ban className="mr-1 inline h-3 w-3" />
                    Block
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReportConversation(otherParticipant.userId)}
                    className="rounded-pill border border-hairline px-2.5 py-1 text-[11px] text-ink-muted hover:text-bronze"
                  >
                    <Flag className="mr-1 inline h-3 w-3" />
                    Report
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {messages.map((m) => {
                const mine = m.senderId === meId;
                const attachments = Array.isArray(m.attachmentsJson) ? m.attachmentsJson : [];
                return (
                  <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                    <div
                      className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                        mine ? "bg-accent text-white" : "border border-hairline bg-canvas text-ink"
                      }`}
                    >
                      {!mine && (
                        <p className="mb-0.5 text-[11px] font-semibold opacity-75">
                          {m.sender.profile?.displayName || `@${m.sender.handle}`}
                        </p>
                      )}
                      {m.body && <p className="whitespace-pre-line">{m.body}</p>}
                      {m.flaggedLinks && (
                        <p className="mt-1 inline-flex items-center gap-1 rounded bg-bronze-soft px-2 py-0.5 text-[10px] text-bronze">
                          <AlertTriangle className="h-3 w-3" />
                          Shortened or unverified link — open carefully
                        </p>
                      )}
                      {attachments.map((att, idx) => (
                        <a
                          key={idx}
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`mt-2 flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs underline ${
                            mine ? "bg-white/15 text-white" : "bg-surface text-ink"
                          }`}
                        >
                          <Paperclip className="h-3.5 w-3.5 shrink-0" />
                          {att.name}
                        </a>
                      ))}
                      {m.sharedArticle && (
                        <Link
                          href={`/articles/${m.sharedArticle.slug}`}
                          className={`mt-2 flex items-center gap-2 rounded-xl p-2 text-xs ${
                            mine ? "bg-white/15 text-white" : "bg-surface text-ink"
                          }`}
                        >
                          <BookOpen className="h-4 w-4 shrink-0" />
                          <span className="font-medium underline">{m.sharedArticle.title}</span>
                        </Link>
                      )}
                      {m.sharedBoard && (
                        <Link
                          href={`/boards/${m.sharedBoard.id}`}
                          className={`mt-2 flex items-center gap-2 rounded-xl p-2 text-xs ${
                            mine ? "bg-white/15 text-white" : "bg-surface text-ink"
                          }`}
                        >
                          <Bookmark className="h-4 w-4 shrink-0" />
                          <span className="font-medium underline">Board: {m.sharedBoard.title}</span>
                        </Link>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[10px] text-ink-muted">
                      <span>{formatRelativeDate(m.createdAt)}</span>
                      {mine && (
                        <span className="inline-flex items-center gap-0.5">
                          <CheckCheck className="h-3 w-3 text-accent" />
                          {isMessageSeen(m) ? "Seen" : "Sent"}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleReact(m.id, "👍")}
                        className="inline-flex items-center gap-0.5 hover:text-ink"
                      >
                        <Smile className="h-3 w-3" />
                        {m.reactions.length > 0 ? m.reactions.length : ""}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <form
              onSubmit={handleSendMessage}
              className="space-y-2 border-t border-hairline bg-canvas/50 p-4"
            >
              {pendingAttachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {pendingAttachments.map((att, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 rounded-pill bg-surface-muted px-2.5 py-1 text-[11px] text-ink"
                    >
                      <Paperclip className="h-3 w-3" />
                      {att.name}
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAttachments((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  onChange={handleAttachFile}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach file"
                  aria-label="Attach file"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-hairline bg-surface text-ink-muted hover:text-ink"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
                <input
                  type="text"
                  value={composer}
                  onChange={(e) => {
                    setComposer(e.target.value);
                    socketRef?.emit("chat:typing", {
                      conversationId: selectedId,
                      handle: meHandle,
                    });
                  }}
                  placeholder="Write a thoughtful message..."
                  className="min-w-[180px] flex-1 rounded-pill border border-hairline bg-surface px-4 py-2 text-sm text-ink focus:border-accent focus:outline-none"
                />
                <input
                  type="text"
                  value={shareSlug}
                  onChange={(e) => setShareSlug(e.target.value)}
                  placeholder="Article slug"
                  className="w-36 rounded-pill border border-hairline bg-surface px-3 py-2 text-xs text-ink"
                />
                {myBoards.length > 0 && (
                  <select
                    value={shareBoardId}
                    onChange={(e) => setShareBoardId(e.target.value)}
                    aria-label="Share a board"
                    className="w-36 rounded-pill border border-hairline bg-surface px-3 py-2 text-xs text-ink"
                  >
                    <option value="">Share board...</option>
                    {myBoards.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-pill bg-accent px-5 py-2 text-xs font-medium text-white hover:opacity-90"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send
                </button>
              </div>
              <p className="flex items-center gap-1 text-[11px] text-ink-muted">
                <Shield className="h-3 w-3 text-accent" />
                Protected by link scanning, spam rate limits, and message-request controls.
              </p>
            </form>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-10 text-center text-sm text-ink-muted">
            Select a conversation or start a new study group or reading circle.
          </div>
        )}
      </section>

      {newChatOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-hairline bg-surface p-6 shadow-card-hover">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold text-ink">Start a Conversation</h2>
              <button type="button" onClick={() => setNewChatOpen(false)}>
                <X className="h-4 w-4 text-ink-muted" />
              </button>
            </div>
            <form onSubmit={handleCreateConversation} className="space-y-3">
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as typeof newType)}
                className="w-full rounded-2xl border border-hairline bg-canvas px-3 py-2 text-xs text-ink"
              >
                <option value="DIRECT">1:1 Direct Message</option>
                <option value="GROUP">Study / Lab Group Chat</option>
                <option value="TOPIC_CIRCLE">Open Topic Reading Circle</option>
              </select>

              {newType === "DIRECT" ? (
                <>
                  <input
                    type="text"
                    required
                    value={recipientHandle}
                    onChange={(e) => setRecipientHandle(e.target.value)}
                    placeholder="Recipient handle (e.g. elena_vance)"
                    className="w-full rounded-2xl border border-hairline bg-canvas px-3.5 py-2 text-xs text-ink"
                  />
                  <textarea
                    rows={2}
                    value={initialMsg}
                    onChange={(e) => setInitialMsg(e.target.value)}
                    placeholder="Opening message..."
                    className="w-full rounded-2xl border border-hairline bg-canvas px-3.5 py-2 text-xs text-ink"
                  />
                </>
              ) : (
                <>
                  <input
                    type="text"
                    required
                    value={groupTitle}
                    onChange={(e) => setGroupTitle(e.target.value)}
                    placeholder="Circle or group title"
                    className="w-full rounded-2xl border border-hairline bg-canvas px-3.5 py-2 text-xs text-ink"
                  />
                  <input
                    type="text"
                    value={groupHandles}
                    onChange={(e) => setGroupHandles(e.target.value)}
                    placeholder="Invite handles (comma-separated, optional)"
                    className="w-full rounded-2xl border border-hairline bg-canvas px-3.5 py-2 text-xs text-ink"
                  />
                </>
              )}

              <button
                type="submit"
                className="w-full rounded-pill bg-accent py-2.5 text-xs font-medium text-white"
              >
                Create
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-ink-muted">Loading chat...</div>}>
      <ChatPageInner />
    </Suspense>
  );
}
