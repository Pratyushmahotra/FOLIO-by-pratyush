import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireUser } from "@/lib/auth/session";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;

    const doc = await prisma.document.findUnique({
      where: { id },
      include: {
        article: { select: { id: true, slug: true, title: true } },
        versions: { orderBy: { versionNum: "desc" }, take: 1 },
      },
    });

    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    if (doc.uploaderId !== user.id && user.role !== "ADMIN") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const latest = doc.versions[0];
    return NextResponse.json({
      id: doc.id,
      originalName: doc.originalName,
      scanStatus: doc.scanStatus,
      conversionStatus: latest?.conversionStatus || "QUEUED",
      errorMessage: latest?.errorMessage || null,
      article: doc.article,
      previewHtml: latest?.convertedHtml?.slice(0, 2000) || null,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to query status" }, { status: 500 });
  }
}
