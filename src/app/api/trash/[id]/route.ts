import { NextResponse } from "next/server";
import { and, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db";
import { media } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { requireApiSession } from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { deleteDriveFileForever, DriveNotConnectedError } from "@/lib/drive";
import { logger } from "@/lib/logger";
import { isUuid } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Deletes an item for good. Only reachable for media that is already in Trash. */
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
    return NextResponse.json({ error: "Invalid media identifier." }, { status: 400 });
  }

  try {
    const db = getDb();
    const inTrash = and(eq(media.id, id), isNotNull(media.deletedAt));
    const [existing] = await db
      .select({
        fileName: media.fileName,
        mediaType: media.mediaType,
        driveFileId: media.driveFileId,
        driveThumbnailFileId: media.driveThumbnailFileId,
      })
      .from(media)
      .where(inTrash)
      .limit(1);
    if (!existing) {
      return NextResponse.json({ error: "Item not found in Trash." }, { status: 404 });
    }

    // Drive first: if it fails, the row stays and the item can still be restored or retried.
    await deleteDriveFileForever(existing.driveFileId);
    if (existing.driveThumbnailFileId) {
      await deleteDriveFileForever(existing.driveThumbnailFileId).catch((err) => {
        logger.warn("trash.delete_thumbnail_warning", { error: err, id });
      });
    }
    await db.delete(media).where(inTrash);

    await logActivity({
      userId: session.userId,
      action: "delete",
      targetType: "media",
      targetId: id,
      summary: `${session.displayName} permanently deleted ${existing.mediaType} "${existing.fileName}"`,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof DriveNotConnectedError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    logger.error("trash.delete_error", { error: err, id });
    return NextResponse.json(
      { error: "This could not be fully deleted. Please try again." },
      { status: 502 }
    );
  }
}
