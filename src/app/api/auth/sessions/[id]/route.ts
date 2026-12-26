import { NextResponse } from "next/server";
import { requireApiSession, revokeUserSession } from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { logger } from "@/lib/logger";
import { isUuid } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const { session, error } = await requireApiSession(req);
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Invalid session ID." }, { status: 400 });
  }

  try {
    const removed = await revokeUserSession(session.userId, id);
    return removed
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: "Session not found." }, { status: 404 });
  } catch (err) {
    logger.error("auth.session_revoke_error", { error: err });
    return NextResponse.json({ error: "Unable to end that session." }, { status: 500 });
  }
}
