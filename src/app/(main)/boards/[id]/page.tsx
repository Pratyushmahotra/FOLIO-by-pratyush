import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth/session";
import { ArticlePinCard } from "@/components/feed/ArticlePinCard";
import { FollowButton } from "@/components/profile/FollowButton";

export const dynamic = "force-dynamic";

export default async function BoardDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getCurrentUser();

  const board = await prisma.board.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, handle: true, profile: { select: { displayName: true } } } },
      items: {
        orderBy: { createdAt: "desc" },
        include: {
          article: {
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
          },
        },
      },
      _count: { select: { followers: true } },
    },
  });

  if (!board) notFound();
  if (board.visibility === "PRIVATE" && board.ownerId !== viewer?.id) {
    notFound();
  }

  const isFollowing = viewer
    ? await prisma.boardFollow.findUnique({
        where: { userId_boardId: { userId: viewer.id, boardId: board.id } },
      })
    : null;

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-hairline bg-surface p-7 shadow-card">
        <div>
          <div className="flex items-center gap-2 text-xs text-ink-muted">
            <span>
              Curated by{" "}
              <Link href={`/profile/${board.owner.handle}`} className="font-medium text-ink hover:underline">
                {board.owner.profile?.displayName || `@${board.owner.handle}`}
              </Link>
            </span>
            {board.visibility === "PRIVATE" && (
              <span className="inline-flex items-center gap-1 rounded-pill bg-surface-muted px-2 py-0.5">
                <Lock className="h-3 w-3" /> Private
              </span>
            )}
          </div>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-ink">{board.title}</h1>
          {board.description && (
            <p className="mt-1 max-w-2xl text-sm text-ink-muted">{board.description}</p>
          )}
        </div>

        {viewer && viewer.id !== board.ownerId && (
          <FollowButton kind="BOARD" targetId={board.id} initialFollowing={Boolean(isFollowing)} />
        )}
      </section>

      {board.items.length === 0 ? (
        <div className="rounded-3xl border border-hairline bg-surface p-12 text-center text-sm text-ink-muted">
          No articles pinned to this board yet.
        </div>
      ) : (
        <div className="columns-1 gap-6 sm:columns-2 lg:columns-3 xl:columns-4">
          {board.items.map((item, idx) => (
            <ArticlePinCard key={item.id} article={item.article} index={idx} />
          ))}
        </div>
      )}
    </div>
  );
}
