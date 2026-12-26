import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { listMediaItems } from "@/lib/media-queries";
import { isUuid } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { session, error } = await requireApiSession(req);
  if (error) return error;

  const url = new URL(req.url);
  const typeParam = url.searchParams.get("type");
  const type =
    typeParam === "photo" || typeParam === "video" ? typeParam : "all";

  const sortParam = url.searchParams.get("sort");
  const sort =
    sortParam === "oldest" ||
    sortParam === "name_asc" ||
    sortParam === "name_desc" ||
    sortParam === "size_desc" ||
    sortParam === "captured_desc"
      ? sortParam
      : "newest";

  const albumIdParam = url.searchParams.get("albumId");
  if (albumIdParam && !isUuid(albumIdParam)) {
    return NextResponse.json({ error: "Invalid album ID." }, { status: 400 });
  }

  const page = Number(url.searchParams.get("page") ?? "1");
  const limit = Number(url.searchParams.get("limit") ?? "24");

  try {
    const result = await listMediaItems({
      userId: session.userId,
      type,
      search: url.searchParams.get("search") ?? undefined,
      sort,
      favoritesOnly: url.searchParams.get("favorites") === "true",
      albumId: albumIdParam ?? undefined,
      page: Number.isFinite(page) ? page : 1,
      limit: Number.isFinite(limit) ? limit : 24,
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
