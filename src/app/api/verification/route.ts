import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";

const verificationSchema = z.object({
  institutionalEmail: z.string().email().optional().or(z.literal("")),
  orcidUrl: z.string().url().optional().or(z.literal("")),
  scholarUrl: z.string().url().optional().or(z.literal("")),
  linkedinUrl: z.string().url().optional().or(z.literal("")),
  credentialFileKey: z.string().max(400).optional(),
  notes: z.string().max(800).default(""),
});

export async function GET() {
  try {
    const user = await requireUser();
    const requests = await prisma.verificationRequest.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ requests });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load verification requests" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const parsed = verificationSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid verification details" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (!d.institutionalEmail && !d.orcidUrl && !d.scholarUrl && !d.linkedinUrl && !d.credentialFileKey) {
      return NextResponse.json(
        { error: "Provide at least one credential (institutional email, ORCID, Scholar, LinkedIn, or document)." },
        { status: 400 }
      );
    }

    const pending = await prisma.verificationRequest.findFirst({
      where: { userId: user.id, status: "PENDING" },
    });
    if (pending) {
      return NextResponse.json(
        { error: "You already have a verification request awaiting review." },
        { status: 409 }
      );
    }

    const created = await prisma.verificationRequest.create({
      data: {
        userId: user.id,
        institutionalEmail: d.institutionalEmail || null,
        orcidUrl: d.orcidUrl || null,
        scholarUrl: d.scholarUrl || null,
        linkedinUrl: d.linkedinUrl || null,
        credentialFileKey: d.credentialFileKey || null,
        notes: d.notes,
      },
    });

    return NextResponse.json({ ok: true, request: created }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to submit verification" }, { status: 500 });
  }
}
