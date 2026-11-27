import { NextRequest, NextResponse } from "next/server";
import { ReportStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireRole } from "@/lib/auth/session";

const resolveSchema = z.object({
  status: z.enum(["RESOLVED", "DISMISSED", "UNDER_REVIEW"]),
  resolution: z.string().max(500).default(""),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await assertSameOrigin();
    const mod = await requireRole(["MODERATOR", "ADMIN"]);
    const { id } = await params;

    const parsed = resolveSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid resolution" }, { status: 400 });
    }

    await prisma.report.update({
      where: { id },
      data: {
        status: parsed.data.status as ReportStatus,
        resolution: parsed.data.resolution,
        resolvedById: mod.id,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Report update failed" }, { status: 500 });
  }
}
