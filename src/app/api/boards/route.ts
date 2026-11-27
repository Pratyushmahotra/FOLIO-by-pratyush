import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { BoardVisibility } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, getCurrentUser, requireUser } from "@/lib/auth/session";
import { slugify } from "@/lib/utils";

const boardSchema = z.object({
  title: z.string().min(2).max(100),
  description: z.string().max(400).default(""),
  visibility: z.enum(["PUBLIC", "PRIVATE"]).default("PUBLIC"),
});

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  const mine = req.nextUrl.searchParams.get("mine") === "true";

  if (mine) {
    if (!user) return NextResponse.json({ boards: [] });
    const boards = await prisma.board.findMany({
      where: { ownerId: user.id },
      orderBy: { updatedAt: "desc" },
      include: {
        items: {
          take: 4,
          include: { article: { include: { coverVisual: true } } },
        },
        _count: { select: { items: true, followers: true } },
      },
    });
    return NextResponse.json({ boards });
  }

  const boards = await prisma.board.findMany({
    where: { visibility: BoardVisibility.PUBLIC },
    orderBy: { updatedAt: "desc" },
    take: 24,
    include: {
      owner: { select: { handle: true, profile: { select: { displayName: true } } } },
      items: {
        take: 4,
        include: { article: { include: { coverVisual: true } } },
      },
      _count: { select: { items: true, followers: true } },
    },
  });
  return NextResponse.json({ boards });
}

export async function POST(req: NextRequest) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const parsed = boardSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid board details" }, { status: 400 });
    }

    const slug = `${slugify(parsed.data.title) || "board"}-${crypto.randomBytes(2).toString("hex")}`;
    const board = await prisma.board.create({
      data: {
        ownerId: user.id,
        title: parsed.data.title.trim(),
        slug,
        description: parsed.data.description.trim(),
        visibility: parsed.data.visibility as BoardVisibility,
      },
    });

    return NextResponse.json({ ok: true, board }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not create board" }, { status: 500 });
  }
}
