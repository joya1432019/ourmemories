import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { and, desc, eq, gt, lt, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { authRateLimits, sessions, users } from "@/db/schema";
import { generateOpaqueToken, sha256Hex } from "./crypto";
import { isProductionCookieSecure } from "./env";
import { logger } from "./logger";
import { describeUserAgent } from "./user-agent";
import type { SessionInfo } from "@/types/api";

export const SESSION_COOKIE_NAME = "om_session";
const BCRYPT_ROUNDS = 12;
const STANDARD_SESSION_MS = 24 * 60 * 60 * 1000; // 24 hours
const REMEMBER_SESSION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const LAST_SEEN_UPDATE_INTERVAL_MS = 5 * 60 * 1000;

// Rate limit settings (persistent in PostgreSQL)
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 min
const MAX_ATTEMPTS_PER_USER = 5;
const MAX_ATTEMPTS_PER_IP = 15;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 min

// Dummy hash so unknown usernames take roughly the same bcrypt verification time
const DUMMY_HASH =
  "$2b$12$CwTycUXWue0Thq9StjUM0uJ8uP1x1t4R7t6pU0xR7pR7pR7pR7pR.";

export interface SessionUser {
  sessionId: string;
  userId: string;
  username: string;
  displayName: string;
  createdAt: Date;
  expiresAt: Date;
  rememberMe: boolean;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}

export async function burnDummyPasswordCheck(password: string): Promise<void> {
  await bcrypt.compare(password, DUMMY_HASH).catch(() => false);
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);
  return "unknown";
}

export async function createSessionRecord(params: {
  userId: string;
  rememberMe: boolean;
  ipAddress: string;
  userAgent: string | null;
}): Promise<{ rawToken: string; expiresAt: Date }> {
  const db = getDb();
  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  const ttl = params.rememberMe ? REMEMBER_SESSION_MS : STANDARD_SESSION_MS;
  const expiresAt = new Date(Date.now() + ttl);

  await db.insert(sessions).values({
    userId: params.userId,
    sessionTokenHash: tokenHash,
    rememberMe: params.rememberMe,
    ipAddress: params.ipAddress,
    userAgent: params.userAgent?.slice(0, 255) ?? null,
    expiresAt,
  });

  // Opportunistic cleanup of expired sessions (non-blocking)
  void db
    .delete(sessions)
    .where(lt(sessions.expiresAt, new Date()))
    .catch(() => undefined);

  return { rawToken, expiresAt };
}

export function setSessionCookie(
  res: NextResponse,
  rawToken: string,
  expiresAt: Date,
  rememberMe: boolean
) {
  res.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isProductionCookieSecure(),
    sameSite: "lax",
    path: "/",
    ...(rememberMe
      ? { expires: expiresAt, maxAge: Math.floor((expiresAt.getTime() - Date.now()) / 1000) }
      : {}),
  });
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProductionCookieSecure(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
}

function parseCookieHeader(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function getSessionFromToken(
  rawToken: string | null | undefined
): Promise<SessionUser | null> {
  if (!rawToken || rawToken.length < 20 || rawToken.length > 200) {
    return null;
  }

  const db = getDb();
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();

  const rows = await db
    .select({
      sessionId: sessions.id,
      userId: users.id,
      username: users.username,
      displayName: users.displayName,
      createdAt: users.createdAt,
      expiresAt: sessions.expiresAt,
      rememberMe: sessions.rememberMe,
      lastSeenAt: sessions.lastSeenAt,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.sessionTokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  if (now.getTime() - row.lastSeenAt.getTime() > LAST_SEEN_UPDATE_INTERVAL_MS) {
    void db
      .update(sessions)
      .set({ lastSeenAt: now })
      .where(eq(sessions.id, row.sessionId))
      .catch(() => undefined);
  }

  return {
    sessionId: row.sessionId,
    userId: row.userId,
    username: row.username,
    displayName: row.displayName,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    rememberMe: row.rememberMe,
  };
}

export async function getCurrentSession(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    return await getSessionFromToken(rawToken);
  } catch (err) {
    logger.error("session.read_failed", { error: err });
    return null;
  }
}

export async function getSessionFromRequest(
  req: Request
): Promise<SessionUser | null> {
  const rawToken = parseCookieHeader(req.headers.get("cookie"), SESSION_COOKIE_NAME);
  return getSessionFromToken(rawToken);
}

export async function requirePageSession(): Promise<SessionUser> {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  return session;
}

export async function requireApiSession(
  req: Request
): Promise<{ session: SessionUser; error: null } | { session: null; error: NextResponse }> {
  try {
    const session = await getSessionFromRequest(req);
    if (!session) {
      return {
        session: null,
        error: NextResponse.json(
          { error: "Authentication required." },
          { status: 401 }
        ),
      };
    }
    return { session, error: null };
  } catch (err) {
    logger.error("auth.require_api_session_error", { error: err });
    return {
      session: null,
      error: NextResponse.json(
        { error: "Authentication service unavailable." },
        { status: 503 }
      ),
    };
  }
}

export async function revokeSessionById(sessionId: string): Promise<void> {
  const db = getDb();
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}

/** Scoped to the owner, so one account can never end the other's sessions. */
export async function revokeUserSession(userId: string, sessionId: string): Promise<boolean> {
  const removed = await getDb()
    .delete(sessions)
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
    .returning({ id: sessions.id });
  return removed.length > 0;
}

export async function listUserSessions(
  userId: string,
  currentSessionId: string
): Promise<SessionInfo[]> {
  const rows = await getDb()
    .select({
      id: sessions.id,
      userAgent: sessions.userAgent,
      lastSeenAt: sessions.lastSeenAt,
      createdAt: sessions.createdAt,
    })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, new Date())))
    .orderBy(desc(sessions.lastSeenAt));
  return rows.map((row) => ({
    id: row.id,
    device: describeUserAgent(row.userAgent),
    lastSeenAt: row.lastSeenAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    current: row.id === currentSessionId,
  }));
}

export async function revokeOtherUserSessions(
  userId: string,
  keepSessionId: string
): Promise<void> {
  const db = getDb();
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), ne(sessions.id, keepSessionId)));
}

// ---------------------------------------------------------------------------
// Persistent Login Rate Limiting (PostgreSQL-backed)
// ---------------------------------------------------------------------------
export async function checkLoginRateLimit(
  username: string,
  ip: string
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  const db = getDb();
  const now = new Date();
  const keys = [
    `user:${username.toLowerCase()}`,
    `ip:${sha256Hex(ip)}`,
  ];

  let maxRetrySec = 0;
  for (const key of keys) {
    const rows = await db
      .select()
      .from(authRateLimits)
      .where(eq(authRateLimits.key, key))
      .limit(1);
    const row = rows[0];
    if (row?.lockedUntil && row.lockedUntil > now) {
      const retrySec = Math.ceil((row.lockedUntil.getTime() - now.getTime()) / 1000);
      if (retrySec > maxRetrySec) maxRetrySec = retrySec;
    }
  }

  if (maxRetrySec > 0) {
    return { allowed: false, retryAfterSeconds: maxRetrySec };
  }
  return { allowed: true };
}

async function bumpRateKey(key: string, maxAttempts: number) {
  const db = getDb();
  const now = new Date();
  const rows = await db
    .select()
    .from(authRateLimits)
    .where(eq(authRateLimits.key, key))
    .limit(1);
  const existing = rows[0];

  if (
    !existing ||
    now.getTime() - existing.windowStartedAt.getTime() > RATE_WINDOW_MS
  ) {
    await db
      .insert(authRateLimits)
      .values({
        key,
        attemptCount: 1,
        windowStartedAt: now,
        lockedUntil: null,
      })
      .onConflictDoUpdate({
        target: authRateLimits.key,
        set: {
          attemptCount: 1,
          windowStartedAt: now,
          lockedUntil: null,
        },
      });
    return;
  }

  const nextCount = existing.attemptCount + 1;
  const lockedUntil =
    nextCount >= maxAttempts ? new Date(now.getTime() + LOCKOUT_MS) : null;

  await db
    .update(authRateLimits)
    .set({
      attemptCount: nextCount,
      lockedUntil,
    })
    .where(eq(authRateLimits.key, key));
}

export async function recordFailedLoginAttempt(username: string, ip: string) {
  await Promise.all([
    bumpRateKey(`user:${username.toLowerCase()}`, MAX_ATTEMPTS_PER_USER),
    bumpRateKey(`ip:${sha256Hex(ip)}`, MAX_ATTEMPTS_PER_IP),
  ]);
}

export async function clearLoginRateLimit(username: string, ip: string) {
  const db = getDb();
  await Promise.all([
    db
      .delete(authRateLimits)
      .where(eq(authRateLimits.key, `user:${username.toLowerCase()}`)),
    db
      .delete(authRateLimits)
      .where(eq(authRateLimits.key, `ip:${sha256Hex(ip)}`)),
  ]);
}
