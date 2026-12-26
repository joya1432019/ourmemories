import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { listMediaItems } from "@/lib/media-queries";
import { SORTS } from "@/lib/prefs";
import { getPrefs } from "@/lib/prefs-server";
import { isUuid, parseDay } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { session, error } = await requireApiSession(req);
  if (error) return error;

  const url = new URL(req.url);
  const typeParam = url.searchParams.get("type");
  const type =
    typeParam === "photo" || typeParam === "video" ? typeParam : "all";

  const sort = SORTS.find((s) => s === url.searchParams.get("sort"));

  const albumId = url.searchParams.get("albumId") ?? undefined;
  const excludeAlbumId = url.searchParams.get("excludeAlbumId") ?? undefined;
  if ((albumId && !isUuid(albumId)) || (excludeAlbumId && !isUuid(excludeAlbumId))) {
    return NextResponse.json({ error: "Invalid album ID." }, { status: 400 });
  }

  const count = (name: string) => Number(url.searchParams.get(name)) || undefined;

  try {
    const { timeZone } = await getPrefs();
    const result = await listMediaItems({
      userId: session.userId,
      type,
      search: url.searchParams.get("search") ?? undefined,
      sort,
      favoritesOnly: url.searchParams.get("favorites") === "true",
      albumId,
      excludeAlbumId,
      from: parseDay(url.searchParams.get("from")),
      to: parseDay(url.searchParams.get("to")),
      timeZone,
      offset: count("offset"),
      limit: count("limit"),
    });
    return NextResponse.json(result);
  } catch (err) {
    logger.error("media.list_error", { error: err });
    return NextResponse.json(
      { error: "Unable to load media library." },
      { status: 500 }
    );
  }
}
