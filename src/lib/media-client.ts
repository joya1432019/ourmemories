"use client";

export interface ExtractedMediaMeta {
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  capturedAt: string | null;
  thumbnailBlob: Blob | null;
  thumbnailMime: string | null;
}

/**
 * Lightweight, dependency-free JPEG EXIF DateTimeOriginal parser.
 */
async function extractJpegCapturedAt(file: File): Promise<string | null> {
  if (file.type !== "image/jpeg" && !/\.jpe?g$/i.test(file.name)) return null;
  try {
    const slice = await file.slice(0, 128 * 1024).arrayBuffer();
    const view = new DataView(slice);
    if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) return null;

    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffda || marker === 0xffd9) break;
      const segmentLen = view.getUint16(offset, false);
      if (marker === 0xffe1 && segmentLen >= 8) {
        // Exif header check
        const exifHeader = String.fromCharCode(
          view.getUint8(offset + 2),
          view.getUint8(offset + 3),
          view.getUint8(offset + 4),
          view.getUint8(offset + 5)
        );
        if (exifHeader === "Exif") {
          const tiffStart = offset + 8;
          const endian = view.getUint16(tiffStart, false);
          const little = endian === 0x4949;
          const firstIfdOffset = view.getUint32(tiffStart + 4, little);
          const ifdStart = tiffStart + firstIfdOffset;

          const readAscii = (pos: number, count: number): string => {
            let out = "";
            for (let i = 0; i < count - 1 && pos + i < view.byteLength; i++) {
              out += String.fromCharCode(view.getUint8(pos + i));
            }
            return out;
          };

          const parseIfd = (dirStart: number): { dateStr: string | null; exifSubIfd: number | null } => {
            let dateStr: string | null = null;
            let exifSubIfd: number | null = null;
            if (dirStart + 2 > view.byteLength) return { dateStr, exifSubIfd };
            const count = view.getUint16(dirStart, little);
            for (let i = 0; i < count; i++) {
              const entry = dirStart + 2 + i * 12;
              if (entry + 12 > view.byteLength) break;
              const tag = view.getUint16(entry, little);
              const valCount = view.getUint32(entry + 4, little);
              const valOffset = view.getUint32(entry + 8, little);
              if (tag === 0x8769) {
                exifSubIfd = tiffStart + valOffset;
              } else if ((tag === 0x9003 || tag === 0x0132) && valCount >= 19) {
                const str = readAscii(tiffStart + valOffset, valCount);
                if (/^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}$/.test(str)) {
                  if (tag === 0x9003 || !dateStr) dateStr = str;
                }
              }
            }
            return { dateStr, exifSubIfd };
          };

          const root = parseIfd(ifdStart);
          let rawDate = root.dateStr;
          if (root.exifSubIfd) {
            const sub = parseIfd(root.exifSubIfd);
            if (sub.dateStr) rawDate = sub.dateStr;
          }
          if (rawDate) {
            const iso = rawDate.replace(/^(\d{4}):(\d{2}):(\d{2}) /, "$1-$2-$3T");
            const d = new Date(iso);
            if (!Number.isNaN(d.getTime())) return d.toISOString();
          }
        }
      }
      offset += segmentLen;
    }
  } catch {
    return null;
  }
  return null;
}

async function generateImageMetadata(file: File): Promise<ExtractedMediaMeta> {
  const capturedAt = await extractJpegCapturedAt(file);
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("decode_failed"));
      el.src = url;
    });

    const maxEdge = 640;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
    const tw = Math.max(1, Math.round(img.naturalWidth * scale));
    const th = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext("2d");
    let thumbnailBlob: Blob | null = null;
    let thumbnailMime: string | null = null;
    if (ctx) {
      ctx.drawImage(img, 0, 0, tw, th);
      thumbnailBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/webp", 0.78)
      );
      if (!thumbnailBlob) {
        thumbnailBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/jpeg", 0.8)
        );
      }
      thumbnailMime = thumbnailBlob?.type || null;
    }

    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      durationSeconds: null,
      capturedAt,
      thumbnailBlob,
      thumbnailMime,
    };
  } catch {
    // HEIC or unsupported browser decoder — still allow original upload
    return {
      width: null,
      height: null,
      durationSeconds: null,
      capturedAt: capturedAt ?? (file.lastModified ? new Date(file.lastModified).toISOString() : null),
      thumbnailBlob: null,
      thumbnailMime: null,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function generateVideoMetadata(file: File): Promise<ExtractedMediaMeta> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("timeout")), 8000);
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error("video_decode_failed"));
      };
      video.src = url;
    });

    const width = video.videoWidth || null;
    const height = video.videoHeight || null;
    const durationSeconds =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;

    let thumbnailBlob: Blob | null = null;
    let thumbnailMime: string | null = null;
    if (width && height) {
      const targetTime = durationSeconds ? Math.min(1.0, durationSeconds * 0.15) : 0;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => resolve(), 4000);
        video.onseeked = () => {
          clearTimeout(timer);
          resolve();
        };
        try {
          video.currentTime = targetTime;
        } catch {
          clearTimeout(timer);
          resolve();
        }
      });

      const maxEdge = 640;
      const scale = Math.min(1, maxEdge / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        thumbnailBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/webp", 0.78)
        );
        if (!thumbnailBlob) {
          thumbnailBlob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), "image/jpeg", 0.8)
          );
        }
        thumbnailMime = thumbnailBlob?.type || null;
      }
    }

    return {
      width,
      height,
      durationSeconds,
      capturedAt: file.lastModified ? new Date(file.lastModified).toISOString() : null,
      thumbnailBlob,
      thumbnailMime,
    };
  } catch {
    return {
      width: null,
      height: null,
      durationSeconds: null,
      capturedAt: file.lastModified ? new Date(file.lastModified).toISOString() : null,
      thumbnailBlob: null,
      thumbnailMime: null,
    };
  } finally {
    video.src = "";
    URL.revokeObjectURL(url);
  }
}

export async function extractMediaMeta(file: File): Promise<ExtractedMediaMeta> {
  const isVideo =
    file.type.startsWith("video/") ||
    /\.(mp4|mov|webm|m4v|mkv|avi|3gp)$/i.test(file.name);
  if (isVideo) return generateVideoMetadata(file);
  return generateImageMetadata(file);
}

export interface ChunkUploadController {
  abort: () => void;
}

export function uploadChunkWithProgress(params: {
  url: string;
  chunk: Blob;
  start: number;
  end: number;
  total: number;
  mimeType: string;
  onProgress: (loadedInChunk: number) => void;
  signal: AbortSignal;
}): Promise<{
  status: number;
  json: {
    completed?: boolean;
    bytesCommitted?: number;
    mediaId?: string;
    driveFileId?: string;
    error?: string;
    retryable?: boolean;
  };
}> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", params.url, true);
    xhr.setRequestHeader("Content-Type", params.mimeType || "application/octet-stream");
    xhr.setRequestHeader("Content-Range", `bytes ${params.start}-${params.end}/${params.total}`);

    const onAbort = () => {
      xhr.abort();
    };
    params.signal.addEventListener("abort", onAbort, { once: true });

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        params.onProgress(ev.loaded);
      }
    };

    xhr.onload = () => {
      params.signal.removeEventListener("abort", onAbort);
      let json = {};
      try {
        json = JSON.parse(xhr.responseText || "{}");
      } catch {
        json = {};
      }
      resolve({ status: xhr.status, json });
    };

    xhr.onerror = () => {
      params.signal.removeEventListener("abort", onAbort);
      reject(new Error("Network connection interrupted during upload."));
    };

    xhr.onabort = () => {
      params.signal.removeEventListener("abort", onAbort);
      reject(new DOMException("Upload aborted", "AbortError"));
    };

    xhr.send(params.chunk);
  });
}
