import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import type { Server as SocketIOServer } from "socket.io";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { scanChatMessageContent } from "@/lib/safety/moderation";
import { createNotification } from "@/lib/realtime/notifications";

const messageSchema = z.object({
  body: z.string().max(3000).default(""),
  sharedArticleId: z.string().optional(),
  sharedBoardId: z.string().optional(),
  attachments: z
    .array(
      z.object({
        name: z.string().max(180),
        url: z.string().max(600),
        mimeType: z.string().max(100),
      })
    )
    .max(4)
    .default([]),
});

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const conv = await prisma.conversation.findUnique({
      where: { id },
      include: {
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
      },
    });

    if (!conv) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }

    const isMember = conv.participants.some((p) => p.userId === user.id);
    if (!isMember) {
      if (conv.type === "TOPIC_CIRCLE") {
        // Allow joining open topic reading circles
        await prisma.conversationParticipant.create({
          data: { conversationId: conv.id, userId: user.id },
        });
      } else {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    await prisma.conversationParticipant.updateMany({
      where: { conversationId: id, userId: user.id },
      data: { lastReadAt: new Date() },
    });

    const messages = await prisma.message.findMany({
      where: { conversationId: id, deletedAt: null },
      orderBy: { createdAt: "asc" },
      take: 100,
      include: {
        sender: {
          select: {
            id: true,
            handle: true,
            role: true,
            profile: { select: { displayName: true, avatarUrl: true } },
          },
        },
        sharedArticle: {
          select: {
            id: true,
            slug: true,
            title: true,
            readingTimeMin: true,
            coverVisual: true,
          },
        },
        sharedBoard: {
          select: { id: true, title: true, slug: true },
        },
        reactions: true,
      },
    });

    return NextResponse.json({ conversation: conv, messages });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load messages" }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const { id } = await params;

    const rl = checkRateLimit(`chat:msg:${user.id}`, 30, 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Sending too fast. Wait ${rl.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const membership = await prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId: id, userId: user.id } },
    });
    if (!membership) {
      return NextResponse.json({ error: "Join the conversation before posting." }, { status: 403 });
    }

    const parsed = messageSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid message" }, { status: 400 });
    }

    const bodyText = parsed.data.body.trim();
    if (!bodyText && !parsed.data.sharedArticleId && !parsed.data.sharedBoardId && parsed.data.attachments.length === 0) {
      return NextResponse.json({ error: "Message cannot be empty" }, { status: 400 });
    }

    const scan = scanChatMessageContent(bodyText);
    if (!scan.allowed) {
      return NextResponse.json({ error: scan.reason }, { status: 400 });
    }

    // Ensure no block exists between participants in a DIRECT chat
    const conv = await prisma.conversation.findUnique({
      where: { id },
      include: { participants: true },
    });
    if (!conv) {
      return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
    }
    if (conv.type === "DIRECT") {
      const otherIds = conv.participants.map((p) => p.userId).filter((uid) => uid !== user.id);
      const blocked = await prisma.block.findFirst({
        where: {
          OR: [
            { blockerId: user.id, blockedId: { in: otherIds } },
            { blockerId: { in: otherIds }, blockedId: user.id },
          ],
        },
      });
      if (blocked) {
        return NextResponse.json({ error: "Messaging is blocked between participants." }, { status: 403 });
      }
    }

    const message = await prisma.message.create({
      data: {
        conversationId: id,
        senderId: user.id,
        body: bodyText,
        attachmentsJson: parsed.data.attachments as Prisma.InputJsonValue,
        sharedArticleId: parsed.data.sharedArticleId ?? null,
        sharedBoardId: parsed.data.sharedBoardId ?? null,
        flaggedLinks: scan.flaggedLinks,
      },
      include: {
        sender: {
          select: {
            id: true,
            handle: true,
            role: true,
            profile: { select: { displayName: true, avatarUrl: true } },
          },
        },
        sharedArticle: {
          select: {
            id: true,
            slug: true,
            title: true,
            readingTimeMin: true,
            coverVisual: true,
          },
        },
        sharedBoard: {
          select: { id: true, title: true, slug: true },
        },
        reactions: true,
      },
    });

    await prisma.conversation.update({
      where: { id },
      data: { updatedAt: new Date() },
    });

    const io = (globalThis as unknown as { folioIo?: SocketIOServer }).folioIo;
    if (io) {
      io.to(`conv:${id}`).emit("chat:message", message);
    }

    for (const participant of conv.participants) {
      if (participant.userId !== user.id && !participant.muted) {
        if (io) {
          io.to(`user:${participant.userId}`).emit("chat:message", message);
        }
        await createNotification({
          userId: participant.userId,
          actorId: user.id,
          type: "CHAT_MESSAGE",
          title: `Message from ${user.profile?.displayName || user.handle}`,
          body: bodyText.slice(0, 100) || "Shared an item in chat",
          linkUrl: "/chat",
        });
      }
    }

    return NextResponse.json({ ok: true, message }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to send message" }, { status: 500 });
  }
}
