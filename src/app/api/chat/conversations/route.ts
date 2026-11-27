import { NextRequest, NextResponse } from "next/server";
import { ConversationType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";
import { evaluateDirectMessagePermission } from "@/lib/safety/moderation";
import { createNotification } from "@/lib/realtime/notifications";

const createConvSchema = z.object({
  type: z.enum(["DIRECT", "GROUP", "TOPIC_CIRCLE"]).default("DIRECT"),
  recipientHandle: z.string().optional(),
  participantHandles: z.array(z.string()).max(20).optional(),
  title: z.string().max(100).optional(),
  description: z.string().max(300).optional(),
  articleId: z.string().optional(),
  topicTagId: z.string().optional(),
  initialMessage: z.string().max(2000).optional(),
});

export async function GET() {
  try {
    const user = await requireUser();

    const [memberships, incomingRequests, topicCircles, blocks, mutes] = await Promise.all([
      prisma.conversationParticipant.findMany({
        where: { userId: user.id },
        orderBy: { conversation: { updatedAt: "desc" } },
        include: {
          conversation: {
            include: {
              article: { select: { id: true, slug: true, title: true } },
              topicTag: { select: { id: true, name: true, slug: true } },
              participants: {
                include: {
                  user: {
                    select: {
                      id: true,
                      handle: true,
                      role: true,
                      profile: { select: { displayName: true, avatarUrl: true, institution: true } },
                    },
                  },
                },
              },
              messages: {
                orderBy: { createdAt: "desc" },
                take: 1,
                include: {
                  sender: { select: { handle: true, profile: { select: { displayName: true } } } },
                },
              },
              messageRequests: {
                where: { recipientId: user.id },
              },
            },
          },
        },
      }),
      prisma.messageRequest.findMany({
        where: { recipientId: user.id, status: "PENDING" },
        orderBy: { createdAt: "desc" },
        include: {
          sender: {
            select: {
              id: true,
              handle: true,
              role: true,
              profile: { select: { displayName: true, institution: true, avatarUrl: true } },
            },
          },
          conversation: {
            include: {
              messages: { orderBy: { createdAt: "desc" }, take: 1 },
            },
          },
        },
      }),
      prisma.conversation.findMany({
        where: { type: "TOPIC_CIRCLE" },
        orderBy: { updatedAt: "desc" },
        take: 12,
        include: {
          article: { select: { id: true, slug: true, title: true } },
          topicTag: { select: { name: true, slug: true } },
          _count: { select: { participants: true, messages: true } },
        },
      }),
      prisma.block.findMany({ where: { blockerId: user.id }, select: { blockedId: true } }),
      prisma.mute.findMany({ where: { muterId: user.id }, select: { mutedId: true } }),
    ]);

    // Filter out pending/ignored DM conversations from main inbox until accepted
    const activeConversations = memberships
      .filter((m) => {
        const req = m.conversation.messageRequests[0];
        return !req || req.status === "ACCEPTED";
      })
      .map((m) => ({
        ...m.conversation,
        myLastReadAt: m.lastReadAt,
        myMuted: m.muted,
      }));

    return NextResponse.json({
      conversations: activeConversations,
      messageRequests: incomingRequests,
      topicCircles,
      blockedUserIds: blocks.map((b) => b.blockedId),
      mutedUserIds: mutes.map((m) => m.mutedId),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load conversations" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const parsed = createConvSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid conversation input" }, { status: 400 });
    }

    const d = parsed.data;

    if (d.type === "DIRECT") {
      const handle = d.recipientHandle?.replace(/^@/, "").trim().toLowerCase();
      if (!handle) {
        return NextResponse.json({ error: "Recipient handle is required" }, { status: 400 });
      }
      const recipient = await prisma.user.findUnique({
        where: { handle },
        include: { profile: true },
      });
      if (!recipient || recipient.deletedAt) {
        return NextResponse.json({ error: "Member not found" }, { status: 404 });
      }

      const [follow, block, existingReq] = await Promise.all([
        prisma.follow.findUnique({
          where: { followerId_followingId: { followerId: recipient.id, followingId: user.id } },
        }),
        prisma.block.findFirst({
          where: {
            OR: [
              { blockerId: user.id, blockedId: recipient.id },
              { blockerId: recipient.id, blockedId: user.id },
            ],
          },
        }),
        prisma.messageRequest.findFirst({
          where: { senderId: user.id, recipientId: recipient.id },
        }),
      ]);

      const perm = evaluateDirectMessagePermission({
        senderId: user.id,
        recipientId: recipient.id,
        recipientPolicy: recipient.messagePolicy,
        recipientFollowsSender: Boolean(follow),
        isBlockedEitherWay: Boolean(block),
        existingRequestStatus: existingReq?.status ?? null,
      });

      if (perm.decision === "DENIED") {
        return NextResponse.json({ error: perm.reason }, { status: 403 });
      }

      // Reuse existing 1:1 conversation if already present
      const existingConv = await prisma.conversation.findFirst({
        where: {
          type: "DIRECT",
          AND: [
            { participants: { some: { userId: user.id } } },
            { participants: { some: { userId: recipient.id } } },
          ],
        },
      });
      if (existingConv) {
        return NextResponse.json({ ok: true, conversation: existingConv, requiresRequest: false });
      }

      const conv = await prisma.conversation.create({
        data: {
          type: "DIRECT",
          createdById: user.id,
          participants: {
            create: [
              { userId: user.id, isAdmin: true },
              { userId: recipient.id, isAdmin: false },
            ],
          },
          ...(perm.decision === "REQUIRES_REQUEST"
            ? {
                messageRequests: {
                  create: {
                    senderId: user.id,
                    recipientId: recipient.id,
                    status: "PENDING",
                  },
                },
              }
            : {}),
        },
      });

      if (d.initialMessage?.trim()) {
        await prisma.message.create({
          data: {
            conversationId: conv.id,
            senderId: user.id,
            body: d.initialMessage.trim(),
          },
        });
      }

      await createNotification({
        userId: recipient.id,
        actorId: user.id,
        type: perm.decision === "REQUIRES_REQUEST" ? "MESSAGE_REQUEST" : "CHAT_MESSAGE",
        title:
          perm.decision === "REQUIRES_REQUEST"
            ? `${user.profile?.displayName || user.handle} sent a message request`
            : `New conversation with ${user.profile?.displayName || user.handle}`,
        linkUrl: "/chat",
      });

      return NextResponse.json(
        { ok: true, conversation: conv, requiresRequest: perm.decision === "REQUIRES_REQUEST" },
        { status: 201 }
      );
    }

    // Group or Research Topic Reading Circle
    const handles = (d.participantHandles || []).map((h) => h.replace(/^@/, "").trim().toLowerCase());
    const extraUsers = handles.length
      ? await prisma.user.findMany({
          where: { handle: { in: handles }, deletedAt: null },
          select: { id: true },
        })
      : [];

    const memberIds = Array.from(new Set([user.id, ...extraUsers.map((u) => u.id)]));
    const conv = await prisma.conversation.create({
      data: {
        type: d.type as ConversationType,
        title: d.title?.trim() || (d.type === "TOPIC_CIRCLE" ? "Reading Circle" : "Study Group"),
        description: d.description?.trim() || "",
        articleId: d.articleId ?? null,
        topicTagId: d.topicTagId ?? null,
        createdById: user.id,
        participants: {
          create: memberIds.map((uid) => ({
            userId: uid,
            isAdmin: uid === user.id,
          })),
        },
      },
    });

    return NextResponse.json({ ok: true, conversation: conv }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to start conversation" }, { status: 500 });
  }
}
