import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { assertSameOrigin, AuthError, requireUser } from "@/lib/auth/session";

const profileUpdateSchema = z.object({
  handle: z
    .string()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/, "Handle can only contain letters, numbers, and underscores")
    .optional(),
  displayName: z.string().min(2).max(80),
  bio: z.string().max(600).default(""),
  profession: z.string().max(120).default(""),
  institution: z.string().max(140).default(""),
  expertise: z.string().max(160).default(""),
  avatarUrl: z.string().max(500).nullable().optional(),
  bannerUrl: z.string().max(500).nullable().optional(),
  links: z
    .array(
      z.object({
        label: z.string().min(1).max(40),
        url: z.string().url().max(300),
      })
    )
    .max(6)
    .default([]),
  messagePolicy: z.enum(["EVERYONE", "FOLLOWERS_ONLY", "NOBODY"]).optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    await assertSameOrigin();
    const user = await requireUser();
    const json = await req.json();
    const parsed = profileUpdateSchema.safeParse(json);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid profile data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.handle && data.handle.toLowerCase() !== user.handle.toLowerCase()) {
      const taken = await prisma.user.findUnique({ where: { handle: data.handle.toLowerCase() } });
      if (taken && taken.id !== user.id) {
        return NextResponse.json({ error: "That handle is already taken." }, { status: 409 });
      }
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(data.handle ? { handle: data.handle.toLowerCase() } : {}),
        ...(data.messagePolicy ? { messagePolicy: data.messagePolicy } : {}),
        profile: {
          upsert: {
            create: {
              displayName: data.displayName,
              bio: data.bio,
              profession: data.profession,
              institution: data.institution,
              expertise: data.expertise,
              avatarUrl: data.avatarUrl ?? null,
              bannerUrl: data.bannerUrl ?? null,
              linksJson: data.links,
            },
            update: {
              displayName: data.displayName,
              bio: data.bio,
              profession: data.profession,
              institution: data.institution,
              expertise: data.expertise,
              ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
              ...(data.bannerUrl !== undefined ? { bannerUrl: data.bannerUrl } : {}),
              linksJson: data.links,
            },
          },
        },
      },
      include: { profile: true },
    });

    return NextResponse.json({ ok: true, user: updated });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("profile update error:", err);
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
  }
}
