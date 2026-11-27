import Link from "next/link";
import { notFound } from "next/navigation";
import { Award, BadgeCheck, ExternalLink, Lock } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/session";
import { ArticlePinCard } from "@/components/feed/ArticlePinCard";
import { FollowButton } from "@/components/profile/FollowButton";
import { CoverRenderer } from "@/components/cover/CoverRenderer";
import { ProfileConnectionsTrigger } from "@/components/profile/ConnectionsModal";
import { formatRelativeDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const viewer = await getCurrentUser();

  const user = await prisma.user.findUnique({
    where: { handle: handle.toLowerCase() },
    include: {
      profile: true,
      _count: { select: { followers: true, following: true, articles: true } },
    },
  });

  if (!user || user.deletedAt) notFound();

  const isOwner = viewer?.id === user.id;

  const [articles, boards, ledger, isFollowing] = await Promise.all([
    prisma.article.findMany({
      where: { authorId: user.id, status: "PUBLISHED" },
      orderBy: { publishedAt: "desc" },
      include: {
        author: {
          select: {
            id: true,
            handle: true,
            role: true,
            profile: { select: { displayName: true, institution: true, avatarUrl: true } },
          },
        },
        category: { select: { id: true, name: true, slug: true } },
        coverVisual: true,
        aiSummary: { select: { gist: true } },
      },
    }),
    prisma.board.findMany({
      where: {
        ownerId: user.id,
        ...(isOwner ? {} : { visibility: "PUBLIC" }),
      },
      orderBy: { updatedAt: "desc" },
      include: {
        items: { take: 3, include: { article: { include: { coverVisual: true } } } },
        _count: { select: { items: true } },
      },
    }),
    prisma.pointsLedger.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    viewer && !isOwner
      ? prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: viewer.id, followingId: user.id } },
        })
      : null,
  ]);

  const links = Array.isArray(user.profile?.linksJson)
    ? (user.profile.linksJson as Array<{ label: string; url: string }>)
    : [];

  return (
    <div className="space-y-8">
      {/* Profile Header */}
      <section className="overflow-hidden rounded-3xl border border-hairline bg-surface shadow-card">
        <div className="h-28 bg-gradient-to-r from-accent-soft via-surface-muted to-bronze-soft" />
        <div className="px-6 pb-7 sm:px-8">
          <div className="-mt-10 flex flex-wrap items-end justify-between gap-4">
            <div className="flex items-end gap-4">
              <div className="flex h-20 w-20 items-center justify-center rounded-3xl border-4 border-surface bg-accent text-xl font-semibold text-white shadow-sm">
                {(user.profile?.displayName || user.handle).slice(0, 2).toUpperCase()}
              </div>
              <div className="pb-1">
                <div className="flex items-center gap-2">
                  <h1 className="font-serif text-2xl font-semibold text-ink sm:text-3xl">
                    {user.profile?.displayName || `@${user.handle}`}
                  </h1>
                  {["VERIFIED", "REVIEWER", "MODERATOR", "ADMIN"].includes(user.role) && (
                    <BadgeCheck className="h-5 w-5 text-accent" aria-label="Verified scholar" />
                  )}
                </div>
                <p className="text-xs text-ink-muted">
                  @{user.handle}
                  {user.profile?.profession ? ` · ${user.profile.profession}` : ""}
                  {user.profile?.institution ? ` · ${user.profile.institution}` : ""}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-pill bg-bronze-soft px-3.5 py-1.5 text-xs font-semibold text-bronze">
                <Award className="h-3.5 w-3.5" />
                {user.profile?.pointsTotal || 0} credits
              </span>
              {isOwner ? (
                <Link
                  href="/settings"
                  className="rounded-pill border border-hairline bg-canvas px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
                >
                  Edit profile
                </Link>
              ) : (
                viewer && (
                  <>
                    <FollowButton
                      kind="USER"
                      targetId={user.id}
                      initialFollowing={Boolean(isFollowing)}
                    />
                    <Link
                      href={`/chat?dm=${encodeURIComponent(user.handle)}`}
                      className="rounded-pill border border-hairline bg-canvas px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted"
                    >
                      Message
                    </Link>
                  </>
                )
              )}
            </div>
          </div>

          {user.profile?.bio && (
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink">{user.profile.bio}</p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-5 text-xs text-ink-muted">
            <ProfileConnectionsTrigger
              handle={user.handle}
              followersCount={user._count.followers}
              followingCount={user._count.following}
            />
            <span>
              <strong className="text-ink">{articles.length}</strong> published
            </span>
            {user.profile?.expertise && (
              <span>
                Expertise: <strong className="text-ink">{user.profile.expertise}</strong>
              </span>
            )}
            {links.map((l, idx) => (
              <a
                key={idx}
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
              >
                {l.label}
                <ExternalLink className="h-3 w-3" />
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Boards */}
      {boards.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-ink">Curated Boards</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {boards.map((b) => (
              <Link
                key={b.id}
                href={`/boards/${b.id}`}
                className="group overflow-hidden rounded-3xl border border-hairline bg-surface shadow-card transition-shadow hover:shadow-card-hover"
              >
                <div className="grid h-36 grid-cols-3 gap-0.5 bg-surface-muted">
                  {[0, 1, 2].map((slot) => {
                    const item = b.items[slot];
                    return item ? (
                      <CoverRenderer
                        key={item.id}
                        cover={item.article.coverVisual}
                        title={item.article.title}
                        className="h-full !aspect-auto"
                      />
                    ) : (
                      <div key={slot} className="bg-surface-muted" />
                    );
                  })}
                </div>
                <div className="flex items-center justify-between p-4">
                  <div>
                    <p className="font-serif text-lg font-semibold text-ink group-hover:text-accent">
                      {b.title}
                    </p>
                    <p className="text-xs text-ink-muted">{b._count.items} pins</p>
                  </div>
                  {b.visibility === "PRIVATE" && <Lock className="h-4 w-4 text-ink-muted" />}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Published Articles */}
      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-semibold text-ink">Publications</h2>
        {articles.length === 0 ? (
          <p className="rounded-3xl border border-hairline bg-surface p-8 text-center text-sm text-ink-muted">
            No published monographs yet.
          </p>
        ) : (
          <div className="columns-1 gap-6 sm:columns-2 lg:columns-3 xl:columns-4">
            {articles.map((a, i) => (
              <ArticlePinCard key={a.id} article={a} index={i} />
            ))}
          </div>
        )}
      </section>

      {/* Credit Points Contribution History */}
      {ledger.length > 0 && (
        <section className="rounded-3xl border border-hairline bg-surface p-6 shadow-card">
          <h2 className="font-serif text-xl font-semibold text-ink">Contribution & Credit Ledger</h2>
          <div className="mt-3 divide-y divide-hairline">
            {ledger.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between py-2.5 text-xs">
                <span className="text-ink">{entry.label}</span>
                <span className="flex items-center gap-3">
                  <span className="text-ink-muted">{formatRelativeDate(entry.createdAt)}</span>
                  <span className="font-semibold text-accent">+{entry.delta}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
