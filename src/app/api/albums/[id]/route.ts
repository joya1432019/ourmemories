import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { albums, media } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { requireApiSession } from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { logger } from "@/lib/logger";
import { listMediaItems } from "@/lib/media-queries";
import { albumUpdateSchema, isUuid } from "@/lib/validation";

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
    return NextResponse.json({ error: "Invalid album ID." }, { status: 400 });
  }

  try {
    const db = getDb();
    const [album] = await db
      .select()
      .from(albums)
      .where(eq(albums.id, id))
      .limit(1);

    if (!album) {
      return NextResponse.json({ error: "Album not found." }, { status: 404 });
    }

    const url = new URL(req.url);
    const page = Number(url.searchParams.get("page") ?? "1");
    const limit = Number(url.searchParams.get("limit") ?? "36");

    const mediaList = await listMediaItems({
      userId: session.userId,
      albumId: id,
      page: Number.isFinite(page) ? page : 1,
      limit: Number.isFinite(limit) ? limit : 36,
      sort: "newest",
    });

    return NextResponse.json({
      album: {
        id: album.id,
        name: album.name,
        description: album.description,
        coverMediaId: album.coverMediaId,
        coverUrl: album.coverMediaId
          ? `/api/media/${album.coverMediaId}/thumbnail`
          : mediaList.items[0]?.thumbnailUrl ?? null,
        createdAt: album.createdAt.toISOString(),
        updatedAt: album.updatedAt.toISOString(),
      },
      media: mediaList,
    });
  } catch (err) {
    logger.error("albums.get_error", { error: err, id });
    return NextResponse.json({ error: "Unable to load album." }, { status: 500 });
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
    return NextResponse.json({ error: "Invalid album ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = albumUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid album update." },
      { status: 400 }
    );
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(albums)
      .where(eq(albums.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Album not found." }, { status: 404 });
    }

    if (parsed.data.coverMediaId) {
      const [cover] = await db
        .select({ id: media.id })
        .from(media)
        .where(and(eq(media.id, parsed.data.coverMediaId), isNull(media.deletedAt)))
        .limit(1);
      if (!cover) {
        return NextResponse.json({ error: "Cover media item not found." }, { status: 404 });
      }
    }

    const [updated] = await db
      .update(albums)
      .set({
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.description !== undefined
          ? { description: parsed.data.description }
          : {}),
        ...(parsed.data.coverMediaId !== undefined
          ? { coverMediaId: parsed.data.coverMediaId }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(albums.id, id))
      .returning();

    await logActivity({
      userId: session.userId,
      action: "album_update",
      targetType: "album",
      targetId: id,
      summary: `${session.displayName} updated album "${updated?.name ?? existing.name}"`,
    });

    return NextResponse.json({ item: updated });
  } catch (err) {
    logger.error("albums.patch_error", { error: err, id });
    return NextResponse.json({ error: "Unable to update album." }, { status: 500 });
  }
}

/**
 * Deletes an album record WITHOUT deleting any media files (PostgreSQL FK uses ON DELETE SET NULL
 * and album_media rows cascade independently).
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
    return NextResponse.json({ error: "Invalid album ID." }, { status: 400 });
  }

  try {
    const db = getDb();
    const [deleted] = await db
      .delete(albums)
      .where(eq(albums.id, id))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Album not found." }, { status: 404 });
    }

    await logActivity({
      userId: session.userId,
      action: "album_delete",
      targetType: "album",
      targetId: id,
      summary: `${session.displayName} deleted album "${deleted.name}" (media preserved)`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("albums.delete_error", { error: err, id });
    return NextResponse.json({ error: "Unable to delete album." }, { status: 500 });
  }
}
