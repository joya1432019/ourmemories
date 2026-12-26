import { NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/db";
import { media } from "@/db/schema";
import { requireApiSession } from "@/lib/auth";
import { DriveApiError, DriveNotConnectedError, streamDriveFile } from "@/lib/drive";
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
        mimeType: media.mimeType,
        fileSize: media.fileSize,
      })
      .from(media)
      .where(and(eq(media.id, id), isNull(media.deletedAt)))
      .limit(1);

    if (!row) {
      return NextResponse.json({ error: "Media not found." }, { status: 404 });
    }

    const rangeHeader = req.headers.get("range");
    const driveRes = await streamDriveFile(row.driveFileId, rangeHeader);

    if (driveRes.status === 416) {
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${row.fileSize}` },
      });
    }

    if (!driveRes.ok) {
      return NextResponse.json(
        { error: "Unable to stream media from Google Drive." },
        { status: driveRes.status === 404 ? 404 : 502 }
      );
    }

    const headers = new Headers();
    headers.set("Content-Type", row.mimeType || driveRes.headers.get("content-type") || "application/octet-stream");
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "private, no-store, max-age=0");
    headers.set("Vary", "Cookie");
    headers.set("X-Content-Type-Options", "nosniff");

    const contentRange = driveRes.headers.get("content-range");
    if (contentRange) headers.set("Content-Range", contentRange);

    const contentLength = driveRes.headers.get("content-length");
    if (contentLength) {
      headers.set("Content-Length", contentLength);
    } else if (!rangeHeader) {
      headers.set("Content-Length", String(row.fileSize));
    }

    return new Response(driveRes.body, {
      status: driveRes.status === 206 ? 206 : 200,
      headers,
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
    logger.error("media.stream_error", { error: err, id });
    return NextResponse.json({ error: "Stream interrupted." }, { status: 502 });
  }
}
