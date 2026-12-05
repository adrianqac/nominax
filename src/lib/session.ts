import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { sessions } from "@/db/schema";
import { createId } from "@/lib/id";

export const SESSION_COOKIE = "session";
const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000; // 30 días

function getSecretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    throw new Error("Falta la variable de entorno SESSION_SECRET (ver .env.example).");
  }
  return new TextEncoder().encode(secret);
}

interface SessionPayload {
  sessionId: string;
  userId: string;
  expiresAt: number; // epoch ms
  [key: string]: unknown;
}

/** Descifra el JWT de la cookie sin consultar la base de datos. */
export async function decryptSessionCookie(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

/**
 * Crea una sesión: una fila en `sessions` (revocable al cerrar sesión) y una
 * referencia firmada en una cookie httpOnly.
 */
export async function createSession(userId: string) {
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  const [row] = await db.insert(sessions).values({ id: createId(), userId, expiresAt }).returning();

  const token = await new SignJWT({ sessionId: row.id, userId, expiresAt: expiresAt.getTime() })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(getSecretKey());

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "true",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/** ¿La fila de la sesión sigue existiendo y vigente? */
export async function isSessionRowActive(sessionId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return Boolean(row);
}

export async function deleteSession() {
  const cookieStore = await cookies();
  const payload = await decryptSessionCookie(cookieStore.get(SESSION_COOKIE)?.value);
  if (payload?.sessionId) {
    await db.delete(sessions).where(eq(sessions.id, payload.sessionId)).catch(() => {});
  }
  cookieStore.delete(SESSION_COOKIE);
}

export async function getSessionCookieValue(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE)?.value;
}
