import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { media, uploadSessions } from "@/db/schema";
import { requireApiSession } from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { getEnsureFolders, uploadThumbnailBuffer } from "@/lib/drive";
import { logger } from "@/lib/logger";
import {
  isUuid,
  THUMBNAIL_ALLOWED_MIMES,
  verifyMagicBytes,
} from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024;

export async function POST(
  req: Request,
  context: { params: Promise<{ uploadId: string }> }
) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const { session, error } = await requireApiSession(req);
  if (error) return error;

  const { uploadId } = await context.params;
  if (!isUuid(uploadId)) {
    return NextResponse.json({ error: "Invalid upload ID." }, { status: 400 });
  }

  const contentType = req.headers.get("content-type")?.toLowerCase().split(";")[0]?.trim() ?? "";
  if (!THUMBNAIL_ALLOWED_MIMES.has(contentType)) {
    return NextResponse.json(
      { error: "Thumbnail must be JPEG, WebP, or PNG." },
      { status: 415 }
    );
  }

  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(uploadSessions)
      .where(
        and(
          eq(uploadSessions.id, uploadId),
          eq(uploadSessions.userId, session.userId)
        )
      )
      .limit(1);

    const row = rows[0];
    if (!row || row.status !== "completed" || !row.mediaId) {
      return NextResponse.json(
        { error: "Upload must complete before attaching a thumbnail." },
        { status: 404 }
      );
    }

    const buf = Buffer.from(await req.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > MAX_THUMBNAIL_BYTES) {
      return NextResponse.json(
        { error: "Thumbnail must be between 1 byte and 2 MB." },
        { status: 413 }
      );
    }

    if (!verifyMagicBytes(buf.subarray(0, 32), contentType)) {
      return NextResponse.json(
        { error: "Invalid thumbnail image signature." },
        { status: 415 }
      );
    }

    const ext = contentType === "image/webp" ? ".webp" : contentType === "image/png" ? ".png" : ".jpg";
    const { folders } = await getEnsureFolders();
    const thumbFileId = await uploadThumbnailBuffer({
      fileName: `thumb_${row.mediaId}${ext}`,
      mimeType: contentType,
      data: buf,
      thumbnailsFolderId: folders.thumbnailsFolderId,
    });

    await db
      .update(media)
      .set({ driveThumbnailFileId: thumbFileId })
      .where(eq(media.id, row.mediaId));

    return NextResponse.json({ ok: true, thumbnailId: thumbFileId });
  } catch (err) {
    logger.warn("upload.thumbnail_failed", { error: err, uploadId });
    return NextResponse.json(
      { error: "Thumbnail upload failed (media itself is saved safely)." },
      { status: 502 }
    );
  }
}
