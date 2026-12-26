/** Accepted upload formats. Kept free of server and zod imports so the browser can share it. */
export const IMAGE_MIME_MAP: Record<string, string[]> = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/heic": [".heic"],
  "image/heif": [".heif"],
};

export const VIDEO_MIME_MAP: Record<string, string[]> = {
  "video/mp4": [".mp4", ".m4v"],
  "video/quicktime": [".mov"],
  "video/webm": [".webm"],
  "video/x-m4v": [".m4v"],
  "video/x-matroska": [".mkv"],
  "video/avi": [".avi"],
  "video/x-msvideo": [".avi"],
  "video/3gpp": [".3gp"],
};

export const ALL_ALLOWED_MIMES = {
  ...IMAGE_MIME_MAP,
  ...VIDEO_MIME_MAP,
};

export function resolveMediaType(mimeType: string): "photo" | "video" | null {
  const normalized = mimeType.toLowerCase().split(";")[0]?.trim() ?? "";
  if (normalized in IMAGE_MIME_MAP) return "photo";
  if (normalized in VIDEO_MIME_MAP) return "video";
  return null;
}

export function inferMimeFromExtension(fileName: string): string | null {
  const lower = fileName.toLowerCase();
  const dot = lower.lastIndexOf(".");
  if (dot < 0) return null;
  const ext = lower.slice(dot);
  for (const [mime, exts] of Object.entries(ALL_ALLOWED_MIMES)) {
    if (exts.includes(ext)) return mime;
  }
  return null;
}
