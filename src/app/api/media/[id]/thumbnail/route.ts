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

  try {
    const db = getDb();
    const [row] = await db
      .select({
        driveFileId: media.driveFileId,
        driveThumbnailFileId: media.driveThumbnailFileId,
        mediaType: media.mediaType,
        mimeType: media.mimeType,
      })
      .from(media)
      .where(and(eq(media.id, id), isNull(media.deletedAt)))
      .limit(1);

    if (!row) {
      return NextResponse.json({ error: "Media not found." }, { status: 404 });
    }

    const baseHeaders = {
      "Cache-Control": "private, max-age=0, must-revalidate",
      Vary: "Cookie",
      "X-Content-Type-Options": "nosniff",
    };

    // 1. Prefer dedicated private thumbnail stored in Thumbnails/ folder
    if (row.driveThumbnailFileId) {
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
    const fallbackRes = await fetchDriveThumbnailFallback(row.driveFileId).catch(() => null);
    if (fallbackRes?.ok) {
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

    // 4. Minimal neutral SVG placeholder for videos/HEIC awaiting Drive thumbnail processing
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320"><rect width="480" height="320" fill="#140f11"/><circle cx="240" cy="160" r="28" fill="none" stroke="#c9a96e" stroke-opacity="0.45" stroke-width="1.5"/><polygon points="233,147 254,160 233,173" fill="#c9a96e" fill-opacity="0.65"/></svg>`;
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
