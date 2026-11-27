import { NextRequest, NextResponse } from "next/server";
import { ReportTargetType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";

const reportSchema = z.object({
  targetType: z.enum(["ARTICLE", "COMMENT", "MESSAGE", "USER", "BOARD"]),
  targetId: z.string().min(1),
  reason: z.string().min(3).max(140),
  details: z.string().max(1000).default(""),
});

export async function POST(req: NextRequest) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const parsed = reportSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid report details" }, { status: 400 });
    }

    const report = await prisma.report.create({
      data: {
        reporterId: user.id,
        targetType: parsed.data.targetType as ReportTargetType,
        targetId: parsed.data.targetId,
        reason: parsed.data.reason,
        details: parsed.data.details,
      },
    });

    return NextResponse.json({ ok: true, report }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not submit report" }, { status: 500 });
  }
}
