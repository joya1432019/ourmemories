import { NextResponse } from "next/server";
import { logActivity } from "@/lib/activity";
import { requireApiSession } from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { disconnectDrive } from "@/lib/drive";
import { canManageDriveStorage } from "@/lib/env";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const { session, error } = await requireApiSession(req);
  if (error) return error;

  if (!canManageDriveStorage(session.username)) {
    return NextResponse.json(
      { error: "Only the vault owner can disconnect the shared Google Drive storage." },
      { status: 403 }
    );
  }

  try {
    await disconnectDrive();
    await logActivity({
      userId: session.userId,
      action: "drive_disconnect",
      targetType: "storage",
      summary: `${session.displayName} disconnected Google Drive storage`,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("drive.disconnect_error", { error: err });
    return NextResponse.json(
      { error: "Unable to disconnect Google Drive." },
      { status: 500 }
    );
  }
}
