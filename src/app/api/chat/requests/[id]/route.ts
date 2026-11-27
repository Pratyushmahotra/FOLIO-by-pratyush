import { NextRequest, NextResponse } from "next/server";
import { MessageRequestStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";

const actionSchema = z.object({
  action: z.enum(["ACCEPTED", "IGNORED", "BLOCKED"]),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const { id } = await params;

    const parsed = actionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request action" }, { status: 400 });
    }

    const request = await prisma.messageRequest.findUnique({ where: { id } });
    if (!request || request.recipientId !== user.id) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }

    await prisma.messageRequest.update({
      where: { id },
      data: { status: parsed.data.action as MessageRequestStatus },
    });

    if (parsed.data.action === "BLOCKED") {
      await prisma.block.upsert({
        where: { blockerId_blockedId: { blockerId: user.id, blockedId: request.senderId } },
        create: { blockerId: user.id, blockedId: request.senderId },
        update: {},
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update request" }, { status: 500 });
  }
}
