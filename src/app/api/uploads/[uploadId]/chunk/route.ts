import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { albumMedia, media, uploadSessions } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { requireApiSession } from "@/lib/auth";
import { decryptSecret } from "@/lib/crypto";
import { verifyCsrf } from "@/lib/csrf";
import { DriveApiError, uploadResumableChunk } from "@/lib/drive";
import { logger } from "@/lib/logger";
import { isUuid, verifyMagicBytes } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CHUNK_BYTES = 4 * 1024 * 1024; // Safety cap below Vercel 4.5 MB limit

function parseContentRange(header: string | null): {
  start: number;
  end: number;
  total: number;
} | null {
  if (!header) return null;
  const match = /^bytes (\d+)-(\d+)\/(\d+)$/i.exec(header.trim());
  if (!match?.[1] || !match[2] || !match[3]) return null;
  const start = Number(match[1]);
  const end = Number(match[2]);
  const total = Number(match[3]);
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    !Number.isSafeInteger(total) ||
    start < 0 ||
    end < start ||
    end >= total
  ) {
    return null;
  }
  return { start, end, total };
}

export async function PUT(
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

  const range = parseContentRange(req.headers.get("content-range"));
  if (!range) {
    return NextResponse.json(
      { error: "Missing or invalid Content-Range header." },
      { status: 400 }
    );
  }

  const expectedLength = range.end - range.start + 1;
  if (expectedLength <= 0 || expectedLength > MAX_CHUNK_BYTES) {
    return NextResponse.json(
      { error: "Chunk size out of allowed bounds." },
      { status: 413 }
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

    const uploadSession = rows[0];
    if (!uploadSession) {
      return NextResponse.json({ error: "Upload session not found." }, { status: 404 });
    }
    if (uploadSession.status === "cancelled") {
      return NextResponse.json({ error: "Upload was cancelled." }, { status: 409 });
    }
    if (uploadSession.status === "completed" && uploadSession.mediaId) {
      return NextResponse.json({
        completed: true,
        bytesCommitted: Number(uploadSession.fileSize),
        mediaId: uploadSession.mediaId,
      });
    }
    if (range.total !== Number(uploadSession.fileSize)) {
      return NextResponse.json(
        { error: "Content-Range total does not match initialized file size." },
        { status: 400 }
      );
    }

    const arrayBuf = await req.arrayBuffer();
    const chunk = Buffer.from(arrayBuf);
    if (chunk.byteLength !== expectedLength) {
      return NextResponse.json(
        { error: "Chunk byte length does not match Content-Range." },
        { status: 400 }
      );
    }

    // Validate magic bytes on chunk 0 to block spoofed non-media files
    if (range.start === 0) {
      if (!verifyMagicBytes(chunk.subarray(0, 64), uploadSession.mimeType)) {
        await db
          .update(uploadSessions)
          .set({
            status: "failed",
            errorMessage: "File signature does not match declared image/video format.",
            updatedAt: new Date(),
          })
          .where(eq(uploadSessions.id, uploadId));
        return NextResponse.json(
          { error: "File content signature does not match its declared media format." },
          { status: 415 }
        );
      }
    }

    const resumableUri = decryptSecret(uploadSession.encryptedResumableUri);
    const result = await uploadResumableChunk({
      resumableUri,
      chunk,
      start: range.start,
      end: range.end,
      total: range.total,
      mimeType: uploadSession.mimeType,
    });

    if (!result.completed || !result.driveFile) {
      await db
        .update(uploadSessions)
        .set({
          status: "uploading",
          bytesUploaded: result.bytesCommitted,
          errorMessage: null,
          updatedAt: new Date(),
        })
        .where(eq(uploadSessions.id, uploadId));

      return NextResponse.json({
        completed: false,
        bytesCommitted: result.bytesCommitted,
      });
    }

    // Persist finalized media record inside transaction
    const driveFile = result.driveFile;
    const savedMedia = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(media)
        .values({
          driveFileId: driveFile.id,
          fileName: uploadSession.fileName,
          mimeType: uploadSession.mimeType,
          fileSize: driveFile.size || Number(uploadSession.fileSize),
          mediaType: uploadSession.mediaType,
          width: uploadSession.width,
          height: uploadSession.height,
          durationSeconds: uploadSession.durationSeconds,
          capturedAt: uploadSession.capturedAt,
          uploadedBy: session.userId,
          albumId: uploadSession.albumId,
          storageFolderId: uploadSession.storageFolderId,
        })
        .onConflictDoUpdate({
          target: media.driveFileId,
          set: { fileName: uploadSession.fileName },
        })
        .returning({ id: media.id });

      const mediaId = inserted!.id;

      if (uploadSession.albumId) {
        await tx
          .insert(albumMedia)
          .values({
            albumId: uploadSession.albumId,
            mediaId,
            addedBy: session.userId,
          })
          .onConflictDoNothing();
      }

      await tx
        .update(uploadSessions)
        .set({
          status: "completed",
          bytesUploaded: Number(uploadSession.fileSize),
          driveFileId: driveFile.id,
          mediaId,
          errorMessage: null,
          updatedAt: new Date(),
        })
        .where(eq(uploadSessions.id, uploadId));

      return mediaId;
    });

    await logActivity({
      userId: session.userId,
      action: "upload",
      targetType: "media",
      targetId: savedMedia,
      summary: `${session.displayName} uploaded ${uploadSession.mediaType} "${uploadSession.fileName}"`,
    });

    return NextResponse.json({
      completed: true,
      bytesCommitted: Number(uploadSession.fileSize),
      mediaId: savedMedia,
      driveFileId: driveFile.id,
    });
  } catch (err) {
    if (err instanceof DriveApiError) {
      const db = getDb();
      await db
        .update(uploadSessions)
        .set({
          status: "failed",
          errorMessage: err.message,
          updatedAt: new Date(),
        })
        .where(eq(uploadSessions.id, uploadId))
        .catch(() => undefined);

      return NextResponse.json(
        { error: err.message, retryable: err.retryable },
        { status: err.status >= 400 && err.status < 600 ? err.status : 502 }
      );
    }
    logger.error("upload.chunk_error", { error: err, uploadId });
    return NextResponse.json(
      { error: "Chunk upload failed. You can retry to resume.", retryable: true },
      { status: 502 }
    );
  }
}
