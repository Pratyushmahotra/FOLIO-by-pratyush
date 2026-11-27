import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/jwt";

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const session = await prisma.session.findUnique({
    where: { id: payload.sid },
    include: {
      user: {
        include: { profile: true },
      },
    },
  });

  if (!session || session.expiresAt < new Date() || session.user.deletedAt) {
    return null;
  }

  return session.user;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    throw new AuthError("Authentication required", 401);
  }
  return user;
}

const ROLE_ORDER: Record<Role, number> = {
  USER: 0,
  VERIFIED: 1,
  REVIEWER: 2,
  MODERATOR: 3,
  ADMIN: 4,
};

export function hasRoleAtLeast(userRole: Role, minimum: Role): boolean {
  return ROLE_ORDER[userRole] >= ROLE_ORDER[minimum];
}

export async function requireRole(allowed: Role[]) {
  const user = await requireUser();
  if (!allowed.includes(user.role)) {
    throw new AuthError("Insufficient permissions", 403);
  }
  return user;
}

/**
 * Verifies same-origin for state-changing API requests (CSRF defense-in-depth alongside SameSite=Lax).
 */
export async function assertSameOrigin() {
  const hdrs = await headers();
  const origin = hdrs.get("origin");
  const host = hdrs.get("host");
  if (!origin || !host) return;
  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      throw new AuthError("Cross-origin request blocked", 403);
    }
  } catch (err) {
    if (err instanceof AuthError) throw err;
    throw new AuthError("Invalid request origin", 403);
  }
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}
