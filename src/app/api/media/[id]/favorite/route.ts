import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { favorites, media } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { requireApiSession } from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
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
    return NextResponse.json({ error: "Invalid media ID." }, { status: 400 });
  }

  try {
    const db = getDb();
    const [item] = await db
      .select({ id: media.id, fileName: media.fileName })
      .from(media)
      .where(and(eq(media.id, id), isNull(media.deletedAt)))
      .limit(1);

    if (!item) {
      return NextResponse.json({ error: "Media not found." }, { status: 404 });
    }

    const [existing] = await db
      .select({ id: favorites.id })
      .from(favorites)
      .where(and(eq(favorites.userId, session.userId), eq(favorites.mediaId, id)))
      .limit(1);

    let isFavorite = false;
    if (existing) {
      await db.delete(favorites).where(eq(favorites.id, existing.id));
    } else {
      await db.insert(favorites).values({ userId: session.userId, mediaId: id });
      isFavorite = true;
      await logActivity({
        userId: session.userId,
        action: "favorite",
        targetType: "media",
        targetId: id,
        summary: `${session.displayName} favorited "${item.fileName}"`,
      });
    }

    return NextResponse.json({ isFavorite });
  } catch (err) {
    logger.error("media.favorite_error", { error: err, id });
    return NextResponse.json(
      { error: "Unable to toggle favorite." },
      { status: 500 }
    );
  }
}
