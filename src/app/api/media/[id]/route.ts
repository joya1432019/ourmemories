import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { albumMedia, albums, favorites, media, users } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { requireApiSession } from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { DriveApiError, DriveNotConnectedError, trashDriveFile } from "@/lib/drive";
import { logger } from "@/lib/logger";
import { isUuid, mediaPatchSchema, sanitizeFileName } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, error } = await requireApiSession(req);
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Invalid media ID." }, { status: 400 });
  }

  try {
    const db = getDb();
    const rows = await db
      .select({
        id: media.id,
        driveFileId: media.driveFileId,
        fileName: media.fileName,
        mimeType: media.mimeType,
        fileSize: media.fileSize,
        mediaType: media.mediaType,
        width: media.width,
        height: media.height,
        durationSeconds: media.durationSeconds,
        capturedAt: media.capturedAt,
        createdAt: media.createdAt,
        albumId: media.albumId,
        albumName: albums.name,
        uploaderId: users.id,
        uploaderUsername: users.username,
        uploaderDisplayName: users.displayName,
      })
      .from(media)
      .innerJoin(users, eq(media.uploadedBy, users.id))
      .leftJoin(albums, eq(media.albumId, albums.id))
      .where(and(eq(media.id, id), isNull(media.deletedAt)))
      .limit(1);

    const r = rows[0];
    if (!r) {
      return NextResponse.json({ error: "Media not found." }, { status: 404 });
    }

    const [fav] = await db
      .select({ id: favorites.id })
      .from(favorites)
      .where(and(eq(favorites.userId, session.userId), eq(favorites.mediaId, r.id)))
      .limit(1);

    const albumLinks = await db
      .select({ albumId: albumMedia.albumId, albumName: albums.name })
      .from(albumMedia)
      .innerJoin(albums, eq(albumMedia.albumId, albums.id))
      .where(eq(albumMedia.mediaId, r.id));

    return NextResponse.json({
      item: {
        id: r.id,
        driveFileId: r.driveFileId,
        fileName: r.fileName,
        mimeType: r.mimeType,
        fileSize: Number(r.fileSize),
        mediaType: r.mediaType,
        width: r.width,
        height: r.height,
        durationSeconds: r.durationSeconds,
        capturedAt: r.capturedAt ? r.capturedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
        albumId: r.albumId,
        albumName: r.albumName ?? null,
        albums: albumLinks,
        uploadedBy: {
          id: r.uploaderId,
          username: r.uploaderUsername,
          displayName: r.uploaderDisplayName,
        },
        isFavorite: Boolean(fav),
        thumbnailUrl: `/api/media/${r.id}/thumbnail`,
        streamUrl: `/api/media/${r.id}/stream`,
        downloadUrl: `/api/media/${r.id}/download`,
      },
    });
  } catch (err) {
    logger.error("media.get_error", { error: err, id });
    return NextResponse.json({ error: "Unable to load media item." }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const { session, error } = await requireApiSession(req);
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Invalid media ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = mediaPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid update payload." },
      { status: 400 }
    );
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select({ id: media.id })
      .from(media)
      .where(and(eq(media.id, id), isNull(media.deletedAt)))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Media not found." }, { status: 404 });
    }

    const updates: Partial<typeof media.$inferInsert> = {};
    if (parsed.data.fileName !== undefined) {
      updates.fileName = sanitizeFileName(parsed.data.fileName);
    }
    if (parsed.data.albumId !== undefined) {
      if (parsed.data.albumId !== null) {
        const [album] = await db
          .select({ id: albums.id })
          .from(albums)
          .where(eq(albums.id, parsed.data.albumId))
          .limit(1);
        if (!album) {
          return NextResponse.json({ error: "Album not found." }, { status: 404 });
        }
      }
      updates.albumId = parsed.data.albumId;
    }
    if (parsed.data.capturedAt !== undefined) {
      updates.capturedAt = parsed.data.capturedAt
        ? new Date(parsed.data.capturedAt)
        : null;
    }

    await db.update(media).set(updates).where(eq(media.id, id));
    if (parsed.data.albumId) {
      await db
        .insert(albumMedia)
        .values({
          albumId: parsed.data.albumId,
          mediaId: id,
          addedBy: session.userId,
        })
        .onConflictDoNothing();
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("media.patch_error", { error: err, id });
    return NextResponse.json({ error: "Unable to update media." }, { status: 500 });
  }
}

/**
 * Deletes media by internal DB UUID ONLY — NEVER trusts a client-supplied Google Drive file ID.
 * Moves the file in Google Drive to Trash (recoverable for 30 days) and soft-deletes in PostgreSQL.
 */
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
    return NextResponse.json(
      { error: "Invalid media identifier." },
      { status: 400 }
    );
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
      .where(and(eq(media.id, id), isNull(media.deletedAt)))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Media item not found or already deleted." },
        { status: 404 }
      );
    }

    // Move actual Google Drive file to Trash (using trusted DB driveFileId only)
    await trashDriveFile(existing.driveFileId);

    // Best-effort trash thumbnail as well
    if (existing.driveThumbnailFileId) {
      await trashDriveFile(existing.driveThumbnailFileId).catch((err) => {
        logger.warn("media.trash_thumbnail_warning", { error: err, id });
      });
    }

    await db.transaction(async (tx) => {
      await tx
        .update(media)
        .set({ deletedAt: new Date(), deletedBy: session.userId })
        .where(eq(media.id, existing.id));

      await tx
        .update(albums)
        .set({ coverMediaId: null })
        .where(eq(albums.coverMediaId, existing.id));

      await tx.delete(albumMedia).where(eq(albumMedia.mediaId, existing.id));
    });

    await logActivity({
      userId: session.userId,
      action: "delete",
      targetType: "media",
      targetId: existing.id,
      summary: `${session.displayName} moved ${existing.mediaType} "${existing.fileName}" to Trash`,
    });

    return NextResponse.json({
      ok: true,
      message: "Moved to Google Drive Trash (recoverable for 30 days).",
    });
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
    logger.error("media.delete_error", { error: err, id });
    return NextResponse.json(
      { error: "Unable to move file to Google Drive Trash." },
      { status: 502 }
    );
  }
}
