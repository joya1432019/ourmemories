import { NextResponse } from "next/server";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { albumMedia, albums, media } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { requireApiSession } from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { logger } from "@/lib/logger";
import { albumMediaMutationSchema, isUuid } from "@/lib/validation";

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

  const { id: albumId } = await context.params;
  if (!isUuid(albumId)) {
    return NextResponse.json({ error: "Invalid album ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = albumMediaMutationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid media IDs." },
      { status: 400 }
    );
  }

  try {
    const db = getDb();
    const [album] = await db
      .select({ id: albums.id, name: albums.name })
      .from(albums)
      .where(eq(albums.id, albumId))
      .limit(1);

    if (!album) {
      return NextResponse.json({ error: "Album not found." }, { status: 404 });
    }

    const activeMedia = await db
      .select({ id: media.id })
      .from(media)
      .where(
        and(inArray(media.id, parsed.data.mediaIds), isNull(media.deletedAt))
      );

    if (activeMedia.length === 0) {
      return NextResponse.json(
        { error: "No matching media items found." },
        { status: 404 }
      );
    }

    await db
      .insert(albumMedia)
      .values(
        activeMedia.map((m) => ({
          albumId,
          mediaId: m.id,
          addedBy: session.userId,
        }))
      )
      .onConflictDoNothing();

    await db
      .update(albums)
      .set({ updatedAt: new Date() })
      .where(eq(albums.id, albumId));

    await logActivity({
      userId: session.userId,
      action: "album_media_add",
      targetType: "album",
      targetId: albumId,
      summary: `${session.displayName} added ${activeMedia.length} item(s) to "${album.name}"`,
    });

    return NextResponse.json({ ok: true, added: activeMedia.length });
  } catch (err) {
    logger.error("albums.add_media_error", { error: err, albumId });
    return NextResponse.json(
      { error: "Unable to add media to album." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const { session, error } = await requireApiSession(req);
  if (error) return error;

  const { id: albumId } = await context.params;
  if (!isUuid(albumId)) {
    return NextResponse.json({ error: "Invalid album ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = albumMediaMutationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid media IDs." },
      { status: 400 }
    );
  }

  try {
    const db = getDb();
    await db
      .delete(albumMedia)
      .where(
        and(
          eq(albumMedia.albumId, albumId),
          inArray(albumMedia.mediaId, parsed.data.mediaIds)
        )
      );

    // Also clear primary media.albumId if it pointed to this album
    await db
      .update(media)
      .set({ albumId: null })
      .where(
        and(
          eq(media.albumId, albumId),
          inArray(media.id, parsed.data.mediaIds)
        )
      );

    await db
      .update(albums)
      .set({ updatedAt: new Date() })
      .where(eq(albums.id, albumId));

    await logActivity({
      userId: session.userId,
      action: "album_media_remove",
      targetType: "album",
      targetId: albumId,
      summary: `${session.displayName} removed ${parsed.data.mediaIds.length} item(s) from an album`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("albums.remove_media_error", { error: err, albumId });
    return NextResponse.json(
      { error: "Unable to remove media from album." },
      { status: 500 }
    );
  }
}
