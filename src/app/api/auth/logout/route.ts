import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  getSessionFromRequest,
  revokeSessionById,
} from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  try {
    const session = await getSessionFromRequest(req);
    if (session) {
      await revokeSessionById(session.sessionId);
      logger.info("auth.logout", { userId: session.userId });
    }
  } catch (err) {
    logger.warn("auth.logout_warning", { error: err });
  }

  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
