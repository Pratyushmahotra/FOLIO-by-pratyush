import { NextRequest, NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireRole } from "@/lib/auth/session";

const roleSchema = z.object({
  role: z.enum(["USER", "VERIFIED", "REVIEWER", "MODERATOR", "ADMIN"]),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin();
    const admin = await requireRole(["ADMIN"]);
    const { id } = await params;

    const parsed = roleSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }

    if (id === admin.id && parsed.data.role !== "ADMIN") {
      return NextResponse.json({ error: "Cannot demote your own admin account." }, { status: 400 });
    }

    const updated = await prisma.user.update({
      where: { id },
      data: { role: parsed.data.role as Role },
      select: { id: true, handle: true, role: true },
    });

    if (["VERIFIED", "REVIEWER", "MODERATOR", "ADMIN"].includes(parsed.data.role)) {
      await prisma.article.updateMany({
        where: { authorId: id },
        data: { isVerifiedAuthor: true },
      });
    }

    return NextResponse.json({ ok: true, user: updated });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update user role" }, { status: 500 });
  }
}
