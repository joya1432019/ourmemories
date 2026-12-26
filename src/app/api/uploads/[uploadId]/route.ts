import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { uploadSessions } from "@/db/schema";
import { requireApiSession } from "@/lib/auth";
import { decryptSecret } from "@/lib/crypto";
import { verifyCsrf } from "@/lib/csrf";
import { cancelResumableUpload } from "@/lib/drive";
import { logger } from "@/lib/logger";
import { isUuid } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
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
      return NextResponse.json(
        { error: "Upload already completed." },
        { status: 409 }
      );
    }

    try {
      const resumableUri = decryptSecret(row.encryptedResumableUri);
      await cancelResumableUpload(resumableUri);
    } catch {
      // Ignore decrypt/remote errors during cancellation
    }

    await db
      .update(uploadSessions)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(eq(uploadSessions.id, uploadId));

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("upload.cancel_error", { error: err, uploadId });
    return NextResponse.json(
      { error: "Unable to cancel upload." },
      { status: 500 }
    );
  }
}
