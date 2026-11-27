import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthError, requireUser } from "@/lib/auth/session";

export async function GET() {
  try {
    const user = await requireUser();
    const exportData = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        handle: true,
        email: true,
        phone: true,
        role: true,
        messagePolicy: true,
        createdAt: true,
        profile: true,
        articles: {
          select: {
            id: true,
            slug: true,
            title: true,
            subtitle: true,
            status: true,
            articleType: true,
            publishedAt: true,
            createdAt: true,
          },
        },
        boards: {
          include: {
            items: { select: { articleId: true, note: true, createdAt: true } },
          },
        },
        comments: {
          select: { id: true, articleId: true, body: true, createdAt: true },
        },
        pointsLedger: {
          orderBy: { createdAt: "desc" },
        },
        downloadLogs: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    return new NextResponse(JSON.stringify(exportData, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="folio-export-${user.handle}.json"`,
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Export failed" }, { status: 500 });
  }
}
