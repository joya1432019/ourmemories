import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import {
  burnDummyPasswordCheck,
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSessionRecord,
  getClientIp,
  recordFailedLoginAttempt,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { logger } from "@/lib/logger";
import { loginSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please enter a valid username and password." },
      { status: 400 }
    );
  }

  const username = parsed.data.username.toLowerCase();
  const password = parsed.data.password;
  const rememberMe = parsed.data.rememberMe;
  const ip = getClientIp(req);

  try {
    const rate = await checkLoginRateLimit(username, ip);
    if (!rate.allowed) {
      logger.warn("auth.login_rate_limited", { username, ip });
      return NextResponse.json(
        {
          error: `Too many sign-in attempts. Please wait ${Math.ceil(
            (rate.retryAfterSeconds ?? 60) / 60
          )} minute(s) before trying again.`,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rate.retryAfterSeconds ?? 60),
          },
        }
      );
    }

    const db = getDb();
    const rows = await db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        passwordHash: users.passwordHash,
      })
      .from(users)
      .where(eq(users.username, username))
      .limit(1);

    const user = rows[0];
    if (!user) {
      await burnDummyPasswordCheck(password);
      await recordFailedLoginAttempt(username, ip);
      logger.warn("auth.login_invalid_user", { username, ip });
      return NextResponse.json(
        { error: "Invalid username or password." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      await recordFailedLoginAttempt(username, ip);
      logger.warn("auth.login_invalid_password", { userId: user.id, ip });
      return NextResponse.json(
        { error: "Invalid username or password." },
        { status: 401 }
      );
    }

    await clearLoginRateLimit(username, ip);

    const { rawToken, expiresAt } = await createSessionRecord({
      userId: user.id,
      rememberMe,
      ipAddress: ip,
      userAgent: req.headers.get("user-agent"),
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
      },
    });
    setSessionCookie(res, rawToken, expiresAt, rememberMe);
    logger.info("auth.login_success", { userId: user.id, rememberMe });
    return res;
  } catch (err) {
    logger.error("auth.login_error", { error: err });
    return NextResponse.json(
      { error: "Unable to sign in right now. Verify database connectivity." },
      { status: 500 }
    );
  }
}
