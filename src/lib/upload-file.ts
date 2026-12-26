"use client";

import { api } from "./api-client";
import { extractMediaMeta, uploadChunkWithProgress, type ExtractedMediaMeta } from "./media-client";
import { inferMimeFromExtension, resolveMediaType } from "./media-formats";
import { formatBytes } from "./format";

const DEFAULT_CHUNK_SIZE = 3 * 1024 * 1024;

export interface UploadLimits {
  maxImageBytes: number;
  maxVideoBytes: number;
}

/** What survives a failed attempt, so a retry resumes where Google Drive left off. */
export interface UploadJob {
  file: File;
  mimeType: string;
  albumId: string | null;
  uploadId?: string;
  chunkSize?: number;
  meta?: ExtractedMediaMeta;
}

/** The server looked inside the file and turned it down; trying again won't help. */
export class RejectedFileError extends Error {}

/** Some browsers leave the type blank or non-standard for HEIC, MOV and MKV. */
export function mimeTypeOf(file: { name: string; type: string }): string | null {
  if (resolveMediaType(file.type)) return file.type.toLowerCase();
  return inferMimeFromExtension(file.name);
}

/** The reason a file can't be uploaded, or null. The server checks all of this again. */
export function rejectReason(
  file: { name: string; type: string; size: number },
  limits: UploadLimits
): string | null {
  const mime = mimeTypeOf(file);
  const kind = mime && resolveMediaType(mime);
  if (!kind) return "This file type isn’t supported.";
  if (file.size === 0) return "This file is empty.";
  const max = kind === "photo" ? limits.maxImageBytes : limits.maxVideoBytes;
  return file.size > max ? `Larger than the ${formatBytes(max)} limit for ${kind}s.` : null;
}

/** Sends one file in chunks through our API to Google Drive, then its thumbnail. */
export async function uploadFile(
  job: UploadJob,
  signal: AbortSignal,
  report: (update: {
    status?: "uploading" | "finalizing";
    sent?: number;
    thumbnail?: Blob;
  }) => void
): Promise<void> {
  const { file, mimeType } = job;
  const meta = (job.meta ??= await extractMediaMeta(file));
  if (meta.thumbnailBlob) report({ thumbnail: meta.thumbnailBlob });
  signal.throwIfAborted();

  let offset = 0;
  let completed = false;
  if (job.uploadId) {
    const previous = await api<{ status: string; bytesCommitted: number; expired: boolean }>(
      `/api/uploads/${job.uploadId}/status`,
      { signal }
    ).catch(() => null);
    signal.throwIfAborted();
    if (previous?.status === "completed") completed = true;
    else if (previous && !previous.expired && previous.bytesCommitted >= 0) {
      offset = previous.bytesCommitted;
    } else job.uploadId = undefined;
  }

  if (!job.uploadId) {
    const started = await api<{ uploadId: string; chunkSize?: number }>("/api/uploads/init", {
      method: "POST",
      signal,
      json: {
        fileName: file.name,
        mimeType,
        fileSize: file.size,
        albumId: job.albumId,
        capturedAt: meta.capturedAt,
        width: meta.width,
        height: meta.height,
        durationSeconds: meta.durationSeconds,
      },
    });
    job.uploadId = started.uploadId;
    job.chunkSize = started.chunkSize;
  }

  report({ status: "uploading", sent: completed ? file.size : offset });
  const chunkSize = job.chunkSize || DEFAULT_CHUNK_SIZE;
  while (!completed && offset < file.size) {
    const start = offset;
    const end = Math.min(start + chunkSize, file.size);
    const { status, json } = await uploadChunkWithProgress({
      url: `/api/uploads/${job.uploadId}/chunk`,
      chunk: file.slice(start, end),
      start,
      end: end - 1,
      total: file.size,
      mimeType,
      signal,
      onProgress: (loaded) => report({ sent: Math.min(file.size, start + loaded) }),
    });
    if (status === 415) {
      throw new RejectedFileError("This isn’t really a photo or video, whatever its name says.");
    }
    if (status >= 400) {
      // Google's own faults come back as 500 or 502 with nothing useful for the reader.
      const vague = status === 500 || status === 502 || !json.error;
      throw new Error(vague ? "Google Drive stopped responding. Try again to carry on from here." : json.error);
    }
    completed = Boolean(json.completed);
    offset =
      typeof json.bytesCommitted === "number" && json.bytesCommitted > start
        ? json.bytesCommitted
        : end;
    report({ sent: Math.min(offset, file.size) });
  }

  if (meta.thumbnailBlob && meta.thumbnailMime) {
    report({ status: "finalizing" });
    // Not fatal: the original is already safe in Drive.
    await fetch(`/api/uploads/${job.uploadId}/thumbnail`, {
      method: "POST",
      headers: { "Content-Type": meta.thumbnailMime },
      body: meta.thumbnailBlob,
      signal,
    }).catch(() => undefined);
  }
}
