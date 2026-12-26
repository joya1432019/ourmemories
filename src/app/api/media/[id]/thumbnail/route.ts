import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { media } from "@/db/schema";
import { requireApiSession } from "@/lib/auth";
import { fetchDriveThumbnailFallback, streamDriveFile } from "@/lib/drive";
import { logger } from "@/lib/logger";
import { isUuid } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { error } = await requireApiSession(req);
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Invalid media ID." }, { status: 400 });
  }

  const url = new URL(req.url);
  const includeTrashed = url.searchParams.get("includeTrashed") === "1";
  const large = url.searchParams.get("size") === "large";

  try {
    const db = getDb();
    const whereClause = includeTrashed
      ? eq(media.id, id)
      : and(eq(media.id, id), isNull(media.deletedAt));

    const [row] = await db
      .select({
        id: media.id,
        driveFileId: media.driveFileId,
        driveThumbnailFileId: media.driveThumbnailFileId,
        mediaType: media.mediaType,
        mimeType: media.mimeType,
        deletedAt: media.deletedAt,
      })
      .from(media)
      .where(whereClause)
      .limit(1);

    if (!row) {
      return NextResponse.json({ error: "Media not found." }, { status: 404 });
    }

    // Auth-gated ETag: repeat scrolls return instant 304 without re-fetching Drive bytes,
    // while logged-out requests ALWAYS hit requireApiSession above and receive 401.
    const etag = `"om-thumb-${row.id}-${row.driveThumbnailFileId ?? "raw"}-${row.deletedAt ? "t" : "a"}-${large ? "l" : "s"}"`;
    const baseHeaders: Record<string, string> = {
      "Cache-Control": "private, no-cache, must-revalidate",
      Vary: "Cookie",
      ETag: etag,
      "X-Content-Type-Options": "nosniff",
    };

    if (req.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers: baseHeaders });
    }

    // Full-screen viewing: Google's 2048px rendition, far lighter than the original file
    if (large) {
      const preview = await fetchDriveThumbnailFallback(row.driveFileId, 2048).catch(() => null);
      if (preview) {
        return new Response(preview.body, {
          status: 200,
          headers: {
            ...baseHeaders,
            "Content-Type": preview.headers.get("content-type") || "image/jpeg",
          },
        });
      }
    }

    // 1. Prefer dedicated private thumbnail stored in Thumbnails/ folder
    if (row.driveThumbnailFileId && !(large && row.mediaType === "photo")) {
      const thumbRes = await streamDriveFile(row.driveThumbnailFileId, null).catch(() => null);
      if (thumbRes?.ok) {
        return new Response(thumbRes.body, {
          status: 200,
          headers: {
            ...baseHeaders,
            "Content-Type": thumbRes.headers.get("content-type") || "image/webp",
          },
        });
      }
    }

    // 2. Fallback to Google Drive server-fetched thumbnailLink (never exposed raw to client)
    const fallbackRes = await fetchDriveThumbnailFallback(row.driveFileId, 640).catch(() => null);
    if (fallbackRes) {
      return new Response(fallbackRes.body, {
        status: 200,
        headers: {
          ...baseHeaders,
          "Content-Type": fallbackRes.headers.get("content-type") || "image/jpeg",
        },
      });
    }

    // 3. For photos (non-HEIC), stream original image
    if (
      row.mediaType === "photo" &&
      row.mimeType !== "image/heic" &&
      row.mimeType !== "image/heif"
    ) {
      const fullRes = await streamDriveFile(row.driveFileId, null);
      if (fullRes.ok) {
        return new Response(fullRes.body, {
          status: 200,
          headers: {
            ...baseHeaders,
            "Content-Type": row.mimeType,
          },
        });
      }
    }

    // 4. Minimal neutral SVG placeholder for videos/HEIC awaiting thumbnail processing
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320"><rect width="480" height="320" fill="#171122"/><circle cx="240" cy="160" r="28" fill="none" stroke="#c4a1ff" stroke-opacity="0.55" stroke-width="1.5"/><polygon points="233,147 254,160 233,173" fill="#c4a1ff" fill-opacity="0.72"/></svg>`;
    return new Response(svg, {
      status: 200,
      headers: {
        ...baseHeaders,
        "Content-Type": "image/svg+xml",
      },
    });
  } catch (err) {
    logger.error("media.thumbnail_error", { error: err, id });
    return NextResponse.json({ error: "Unable to load thumbnail." }, { status: 502 });
  }
}
