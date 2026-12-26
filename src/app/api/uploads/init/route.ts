import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { albums, uploadSessions } from "@/db/schema";
import { requireApiSession } from "@/lib/auth";
import { encryptSecret } from "@/lib/crypto";
import { verifyCsrf } from "@/lib/csrf";
import {
  DriveApiError,
  DriveNotConnectedError,
  getEnsureFolders,
  initiateResumableUpload,
} from "@/lib/drive";
import { getUploadLimits } from "@/lib/env";
import { logger } from "@/lib/logger";
import {
  inferMimeFromExtension,
  resolveMediaType,
  sanitizeFileName,
  uploadInitSchema,
  validateFileExtensionMatchesMime,
} from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const { session, error } = await requireApiSession(req);
  if (error) return error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = uploadInitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid upload metadata." },
      { status: 400 }
    );
  }

  const cleanFileName = sanitizeFileName(parsed.data.fileName);
  let mimeType = parsed.data.mimeType.toLowerCase().split(";")[0]?.trim() ?? "";

  // Some browsers leave MIME blank for .heic/.mkv/.mov
  if (!mimeType || mimeType === "application/octet-stream") {
    const inferred = inferMimeFromExtension(cleanFileName);
    if (inferred) mimeType = inferred;
  }

  const mediaType = resolveMediaType(mimeType);
  if (!mediaType) {
    return NextResponse.json(
      {
        error: `Unsupported file format (${mimeType || "unknown"}). Allowed: JPG, JPEG, PNG, WEBP, HEIC, MP4, MOV, WEBM, M4V, MKV, AVI, 3GP.`,
      },
      { status: 415 }
    );
  }

  if (!validateFileExtensionMatchesMime(cleanFileName, mimeType)) {
    return NextResponse.json(
      { error: "File extension does not match its declared media type." },
      { status: 400 }
    );
  }

  const limits = getUploadLimits();
  const maxBytes = mediaType === "photo" ? limits.maxImageBytes : limits.maxVideoBytes;
  if (parsed.data.fileSize > maxBytes) {
    return NextResponse.json(
      {
        error: `File exceeds maximum allowed size (${Math.round(
          maxBytes / (1024 * 1024)
        )} MB for ${mediaType}s).`,
      },
      { status: 413 }
    );
  }

  let capturedAt: Date | null = null;
  if (parsed.data.capturedAt) {
    const d = new Date(parsed.data.capturedAt);
    if (!Number.isNaN(d.getTime()) && d.getFullYear() >= 1970 && d.getFullYear() <= 2100) {
      capturedAt = d;
    }
  }

  try {
    const db = getDb();

    if (parsed.data.albumId) {
      const [album] = await db
        .select({ id: albums.id })
        .from(albums)
        .where(eq(albums.id, parsed.data.albumId))
        .limit(1);
      if (!album) {
        return NextResponse.json({ error: "Selected album not found." }, { status: 404 });
      }
    }

    const { folders } = await getEnsureFolders();
    const targetFolderId =
      mediaType === "photo" ? folders.photosFolderId : folders.videosFolderId;

    const resumableUri = await initiateResumableUpload({
      fileName: cleanFileName,
      mimeType,
      fileSize: parsed.data.fileSize,
      parentFolderId: targetFolderId,
    });

    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const [uploadSession] = await db
      .insert(uploadSessions)
      .values({
        userId: session.userId,
        fileName: cleanFileName,
        mimeType,
        fileSize: parsed.data.fileSize,
        mediaType,
        albumId: parsed.data.albumId ?? null,
        storageFolderId: targetFolderId,
        capturedAt,
        width: parsed.data.width ?? null,
        height: parsed.data.height ?? null,
        durationSeconds: parsed.data.durationSeconds ?? null,
        encryptedResumableUri: encryptSecret(resumableUri),
        bytesUploaded: 0,
        status: "pending",
        expiresAt,
      })
      .returning({ id: uploadSessions.id });

    return NextResponse.json(
      {
        uploadId: uploadSession?.id,
        chunkSize: limits.chunkSizeBytes,
        fileName: cleanFileName,
        mediaType,
        mimeType,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof DriveNotConnectedError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    if (err instanceof DriveApiError) {
      return NextResponse.json({ error: err.message }, { status: err.status >= 400 && err.status < 600 ? err.status : 502 });
    }
    logger.error("upload.init_error", { error: err });
    return NextResponse.json(
      { error: "Unable to initialize upload session." },
      { status: 500 }
    );
  }
}
