"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { io } from "socket.io-client";
import {
  Bell,
  BookOpen,
  Feather,
  FileUp,
  LogOut,
  MessageCircle,
  Search,
  Settings,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import { cn, formatRelativeDate } from "@/lib/utils";

export interface NavUser {
  id: string;
  handle: string;
  role: string;
  profile: {
    displayName: string;
    avatarUrl: string | null;
    pointsTotal: number;
  } | null;
}

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  linkUrl: string | null;
  readAt: string | null;
  createdAt: string;
}

export function Navbar({ user }: { user: NavUser | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const appName = process.env.NEXT_PUBLIC_APP_NAME || "Folio";

  useEffect(() => {
    if (!user) return;
    fetch("/api/notifications")
      .then((r) => r.json())
      .then((d) => {
        setNotifications(d.notifications || []);
        setUnreadCount(d.unreadCount || 0);
      })
      .catch(() => undefined);

    const socket = io({ path: "/api/socket" });
    socket.on("connect", () => {
      socket.emit("join:user", user.id);
    });
    socket.on("notification:new", (notif: NotificationItem) => {
      setNotifications((prev) => [notif, ...prev].slice(0, 30));
      setUnreadCount((c) => c + 1);
    });

    return () => {
      socket.disconnect();
    };
  }, [user]);

  async function toggleNotifications() {
    const next = !notifOpen;
    setNotifOpen(next);
    setMenuOpen(false);
    if (next && unreadCount > 0) {
      await fetch("/api/notifications", { method: "PATCH" }).catch(() => undefined);
      setUnreadCount(0);
    }
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setMenuOpen(false);
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-canvas/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-ink transition-opacity hover:opacity-80"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-white shadow-sm">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-serif text-xl font-semibold tracking-tight">{appName}</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            <Link
              href="/"
              className={cn(
                "rounded-pill px-3.5 py-1.5 text-sm font-medium transition-colors",
                pathname === "/" ? "bg-surface-muted text-ink" : "text-ink-muted hover:text-ink"
              )}
            >
              Explore
            </Link>
            <Link
              href="/search"
              className={cn(
                "rounded-pill px-3.5 py-1.5 text-sm font-medium transition-colors",
                pathname.startsWith("/search")
                  ? "bg-surface-muted text-ink"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              Library
            </Link>
          </nav>
        </div>

        <form onSubmit={handleSearchSubmit} className="hidden max-w-md flex-1 lg:block">
          <label htmlFor="nav-search" className="sr-only">
            Search articles, papers, subjects, or authors
          </label>
          <div className="relative flex items-center">
            <Search
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-ink-muted"
              aria-hidden="true"
            />
            <input
              id="nav-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search papers, essays, subjects, authors..."
              className="w-full rounded-pill border border-hairline bg-surface-muted/70 py-2 pl-10 pr-4 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
            />
          </div>
        </form>

        <div className="flex items-center gap-2">
          {user ? (
            <>
              <Link
                href="/write"
                className="hidden items-center gap-1.5 rounded-pill bg-accent px-3.5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 sm:inline-flex"
              >
                <Feather className="h-3.5 w-3.5" aria-hidden="true" />
                Write
              </Link>
              <Link
                href="/upload"
                title="Upload document"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-hairline bg-surface text-ink-muted transition-colors hover:text-ink"
                aria-label="Upload document"
              >
                <FileUp className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/chat"
                title="Messages"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-hairline bg-surface text-ink-muted transition-colors hover:text-ink"
                aria-label="Messages"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
              </Link>

              <div className="relative">
                <button
                  type="button"
                  onClick={toggleNotifications}
                  title="Notifications"
                  aria-label="Notifications"
                  aria-expanded={notifOpen}
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-hairline bg-surface text-ink-muted transition-colors hover:text-ink"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent" />
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-hairline bg-surface p-3 shadow-card-hover">
                    <div className="mb-2 flex items-center justify-between border-b border-hairline pb-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                        Quiet Notifications
                      </span>
                      <span className="text-[11px] text-ink-muted">{notifications.length}</span>
                    </div>
                    <div className="max-h-72 space-y-1.5 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="py-6 text-center text-xs text-ink-muted">
                          All quiet — no notifications yet.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <Link
                            key={n.id}
                            href={n.linkUrl || "/"}
                            onClick={() => setNotifOpen(false)}
                            className="block rounded-xl px-3 py-2 text-xs transition-colors hover:bg-surface-muted"
                          >
                            <p className="font-medium text-ink">{n.title}</p>
                            {n.body && <p className="mt-0.5 line-clamp-2 text-ink-muted">{n.body}</p>}
                            <p className="mt-1 text-[10px] text-ink-muted">
                              {formatRelativeDate(n.createdAt)}
                            </p>
                          </Link>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen((v) => !v);
                    setNotifOpen(false);
                  }}
                  aria-expanded={menuOpen}
                  className="flex items-center gap-2 rounded-pill border border-hairline bg-surface py-1 pl-1.5 pr-3 text-sm font-medium text-ink transition-colors hover:bg-surface-muted"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent-ink">
                    {(user.profile?.displayName || user.handle).slice(0, 2).toUpperCase()}
                  </span>
                  <span className="hidden max-w-[110px] truncate md:inline">
                    {user.profile?.displayName || user.handle}
                  </span>
                </button>

                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-hairline bg-surface p-1.5 shadow-card-hover">
                    <div className="border-b border-hairline px-3 py-2">
                      <p className="truncate text-sm font-medium text-ink">
                        {user.profile?.displayName || user.handle}
                      </p>
                      <p className="truncate text-xs text-ink-muted">@{user.handle}</p>
                    </div>
                    <Link
                      href={`/profile/${user.handle}`}
                      onClick={() => setMenuOpen(false)}
                      className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink hover:bg-surface-muted"
                    >
                      <UserIcon className="h-4 w-4 text-ink-muted" />
                      Profile & Boards
                    </Link>
                    <Link
                      href="/settings"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink hover:bg-surface-muted"
                    >
                      <Settings className="h-4 w-4 text-ink-muted" />
                      Settings & Verification
                    </Link>
                    {(user.role === "ADMIN" ||
                      user.role === "MODERATOR" ||
                      user.role === "REVIEWER") && (
                      <Link
                        href="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink hover:bg-surface-muted"
                      >
                        <ShieldCheck className="h-4 w-4 text-accent" />
                        Moderation & Review
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-bronze hover:bg-surface-muted"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-pill bg-accent px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
