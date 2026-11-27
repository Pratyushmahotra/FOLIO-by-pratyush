import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "folio_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 14; // 14 days

export interface SessionJwtPayload {
  sub: string; // User ID
  sid: string; // Session DB ID
  role: string;
}

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || "folio-dev-fallback-secret-change-me-32chars";
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(payload: SessionJwtPayload): Promise<string> {
  return new SignJWT({ sid: payload.sid, role: payload.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionJwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub || typeof payload.sid !== "string") {
      return null;
    }
    return {
      sub: payload.sub,
      sid: payload.sid,
      role: typeof payload.role === "string" ? payload.role : "USER",
    };
  } catch {
    return null;
  }
}

export const SESSION_MAX_AGE = SESSION_DURATION_SECONDS;
