import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  getClientIp,
  hashPassword,
  recordFailedLoginAttempt,
  requireApiSession,
  revokeOtherUserSessions,
  verifyPassword,
} from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { logger } from "@/lib/logger";
import { changePasswordSchema, validatePasswordStrength } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const { session, error } = await requireApiSession(req);
  if (error) return error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid password payload." },
      { status: 400 }
    );
  }

  const strengthError = validatePasswordStrength(parsed.data.newPassword);
  if (strengthError) {
    return NextResponse.json({ error: strengthError }, { status: 400 });
  }

  // Same limiter as login, on its own key so a typo here never locks the login page.
  const limiterKey = `password:${session.userId}`;
  const ip = getClientIp(req);

  try {
    const limit = await checkLoginRateLimit(limiterKey, ip);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many attempts. Please wait a few minutes and try again." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    const db = getDb();
    const rows = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, session.userId))
      .limit(1);

    const userRow = rows[0];
    if (!userRow) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    const valid = await verifyPassword(
      parsed.data.currentPassword,
      userRow.passwordHash
    );
    if (!valid) {
      await recordFailedLoginAttempt(limiterKey, ip);
      return NextResponse.json(
        { error: "Current password is incorrect." },
        { status: 401 }
      );
    }

    await clearLoginRateLimit(limiterKey, ip);

    const newHash = await hashPassword(parsed.data.newPassword);
    await db
      .update(users)
      .set({ passwordHash: newHash, updatedAt: new Date() })
      .where(eq(users.id, session.userId));

    if (parsed.data.signOutOtherSessions) {
      await revokeOtherUserSessions(session.userId, session.sessionId);
    }

    await logActivity({
      userId: session.userId,
      action: "password_change",
      targetType: "user",
      targetId: session.userId,
      summary: `${session.displayName} updated their password`,
    });

    logger.info("auth.password_changed", { userId: session.userId });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("auth.password_change_error", { error: err });
    return NextResponse.json(
      { error: "Unable to update password right now." },
      { status: 500 }
    );
  }
}
