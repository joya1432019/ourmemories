import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { uploadSessions } from "@/db/schema";
import { requireApiSession } from "@/lib/auth";
import { decryptSecret } from "@/lib/crypto";
import { queryResumableUploadStatus } from "@/lib/drive";
import { logger } from "@/lib/logger";
import { isUuid } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ uploadId: string }> }
) {
  const { session, error } = await requireApiSession(req);
  if (error) return error;

  const { uploadId } = await context.params;
  if (!isUuid(uploadId)) {
    return NextResponse.json({ error: "Invalid upload ID." }, { status: 400 });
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
    if (!row) {
      return NextResponse.json({ error: "Upload session not found." }, { status: 404 });
    }

    if (row.status === "completed") {
      return NextResponse.json({
        status: "completed",
        bytesCommitted: Number(row.fileSize),
        mediaId: row.mediaId,
        expired: false,
      });
    }
    if (row.status === "cancelled") {
      return NextResponse.json({
        status: "cancelled",
        bytesCommitted: Number(row.bytesUploaded),
        expired: false,
      });
    }

    const resumableUri = decryptSecret(row.encryptedResumableUri);
    const driveStatus = await queryResumableUploadStatus({
      resumableUri,
      total: Number(row.fileSize),
    });

    if (driveStatus.expired) {
      await db
        .update(uploadSessions)
        .set({
          status: "failed",
          errorMessage: "Google Drive upload session expired. Please restart.",
          updatedAt: new Date(),
        })
        .where(eq(uploadSessions.id, uploadId));
    } else if (!driveStatus.completed) {
      await db
        .update(uploadSessions)
        .set({
          bytesUploaded: driveStatus.bytesCommitted,
          updatedAt: new Date(),
        })
        .where(eq(uploadSessions.id, uploadId));
    }

    return NextResponse.json({
      status: driveStatus.expired
        ? "failed"
        : driveStatus.completed
        ? "completed"
        : row.status,
      bytesCommitted: driveStatus.bytesCommitted,
      expired: driveStatus.expired,
      mediaId: row.mediaId,
    });
  } catch (err) {
    logger.error("upload.status_error", { error: err, uploadId });
    return NextResponse.json(
      { error: "Unable to query upload status." },
      { status: 502 }
    );
  }
}
