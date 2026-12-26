import { NextResponse } from "next/server";
import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import { media } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { requireApiSession } from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import {
  DriveApiError,
  DriveNotConnectedError,
  restoreDriveFile,
} from "@/lib/drive";
import { logger } from "@/lib/logger";
import { isUuid } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const { session, error } = await requireApiSession(req);
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Invalid media identifier." }, { status: 400 });
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select({
        id: media.id,
        fileName: media.fileName,
        mediaType: media.mediaType,
        driveFileId: media.driveFileId,
        driveThumbnailFileId: media.driveThumbnailFileId,
      })
      .from(media)
      .where(and(eq(media.id, id), isNotNull(media.deletedAt)))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Item not found in Trash." },
        { status: 404 }
      );
    }

    await restoreDriveFile(existing.driveFileId);
    if (existing.driveThumbnailFileId) {
      await restoreDriveFile(existing.driveThumbnailFileId).catch((err) => {
        logger.warn("media.restore_thumbnail_warning", { error: err, id });
      });
    }

    await db
      .update(media)
      .set({ deletedAt: null, deletedBy: null })
      .where(eq(media.id, existing.id));

    await logActivity({
      userId: session.userId,
      action: "restore",
      targetType: "media",
      targetId: existing.id,
      summary: `${session.displayName} restored ${existing.mediaType} "${existing.fileName}" from Trash`,
    });

    return NextResponse.json({ ok: true, message: "Memory restored to your library." });
  } catch (err) {
    if (err instanceof DriveNotConnectedError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    if (err instanceof DriveApiError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.status >= 400 && err.status < 600 ? err.status : 502 }
      );
    }
    logger.error("media.restore_error", { error: err, id });
    return NextResponse.json(
      { error: "Unable to restore file from Google Drive Trash (it may have expired after 30 days)." },
      { status: 502 }
    );
  }
}
