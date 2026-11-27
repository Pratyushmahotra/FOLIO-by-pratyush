import { NotificationType } from "@prisma/client";
import type { Server as SocketIOServer } from "socket.io";
import { prisma } from "@/lib/prisma";

export async function createNotification(params: {
  userId: string;
  actorId?: string | null;
  type: NotificationType;
  title: string;
  body?: string;
  linkUrl?: string;
  entityType?: string;
  entityId?: string;
}) {
  if (params.actorId && params.actorId === params.userId) {
    return null;
  }

  const notification = await prisma.notification.create({
    data: {
      userId: params.userId,
      actorId: params.actorId ?? null,
      type: params.type,
      title: params.title,
      body: params.body ?? "",
      linkUrl: params.linkUrl ?? null,
      entityType: params.entityType ?? null,
      entityId: params.entityId ?? null,
    },
    include: {
      actor: {
        select: {
          id: true,
          handle: true,
          profile: { select: { displayName: true, avatarUrl: true } },
        },
      },
    },
  });

  const io = (globalThis as unknown as { folioIo?: SocketIOServer }).folioIo;
  if (io) {
    io.to(`user:${params.userId}`).emit("notification:new", notification);
  }

  return notification;
}
