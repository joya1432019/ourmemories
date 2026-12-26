import { z } from "zod";

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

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

export const THUMBNAIL_ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/webp",
  "image/png",
]);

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

export function sanitizeFileName(raw: string): string {
  // Strip any path segments, null bytes, control chars, bidi overrides
  const withoutPath = raw.replace(/\\/g, "/").split("/").pop() ?? "memory";
  const cleaned = withoutPath
    .replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, "")
    .replace(/[<>:"|?*]/g, "_")
    .trim();
  const safe = cleaned.replace(/^\.+/, "") || "memory";
  if (safe.length <= 200) return safe;
  const dot = safe.lastIndexOf(".");
  if (dot > 0 && safe.length - dot <= 12) {
    const ext = safe.slice(dot);
    return safe.slice(0, 200 - ext.length) + ext;
  }
  return safe.slice(0, 200);
}

export function validateFileExtensionMatchesMime(
  fileName: string,
  mimeType: string
): boolean {
  const normalized = mimeType.toLowerCase().split(";")[0]?.trim() ?? "";
  const allowedExts = ALL_ALLOWED_MIMES[normalized];
  if (!allowedExts) return false;
  const lower = fileName.toLowerCase();
  return allowedExts.some((ext) => lower.endsWith(ext));
}

/**
 * Verifies the leading magic bytes on chunk 0 so renamed executables/HTML/SVG
 * cannot be uploaded under image/* or video/* MIME types.
 */
export function verifyMagicBytes(
  header: Uint8Array,
  mimeType: string
): boolean {
  const mime = mimeType.toLowerCase().split(";")[0]?.trim() ?? "";
  if (header.length < 4) return false;

  const startsWith = (...bytes: number[]) =>
    header.length >= bytes.length && bytes.every((b, i) => header[i] === b);

  const asciiAt = (offset: number, length: number) =>
    String.fromCharCode(...header.slice(offset, offset + length));

  switch (mime) {
    case "image/jpeg":
      return startsWith(0xff, 0xd8, 0xff);
    case "image/png":
      return startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "image/webp":
      return (
        header.length >= 12 &&
        asciiAt(0, 4) === "RIFF" &&
        asciiAt(8, 4) === "WEBP"
      );
    case "image/heic":
    case "image/heif":
    case "video/mp4":
    case "video/quicktime":
    case "video/x-m4v":
    case "video/3gpp":
      // ISO Base Media File Format: box type 'ftyp' (or rare 'moov'/'mdat'/'wide'/'free' for older MOV)
      if (header.length < 8) return false;
      const box = asciiAt(4, 4);
      return (
        box === "ftyp" ||
        (mime === "video/quicktime" &&
          (box === "moov" || box === "mdat" || box === "wide" || box === "free"))
      );
    case "video/webm":
    case "video/x-matroska":
      // EBML header: 1A 45 DF A3
      return startsWith(0x1a, 0x45, 0xdf, 0xa3);
    case "video/avi":
    case "video/x-msvideo":
      return (
        header.length >= 12 &&
        asciiAt(0, 4) === "RIFF" &&
        asciiAt(8, 4) === "AVI "
      );
    default:
      return false;
  }
}

export function buildContentDisposition(
  fileName: string,
  disposition: "attachment" | "inline" = "attachment"
): string {
  const safe = sanitizeFileName(fileName);
  const asciiFallback = safe.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(safe).replace(/['()]/g, escape).replace(/\*/g, "%2A");
  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 10) return "Password must be at least 10 characters long.";
  if (password.length > 128) return "Password must be at most 128 characters long.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    return "Password must include uppercase, lowercase, and at least one number.";
  }
  return null;
}

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required").max(64),
  password: z.string().min(1, "Password is required").max(128),
  rememberMe: z.boolean().optional().default(false),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required").max(128),
  newPassword: z.string().min(10, "New password must be at least 10 characters").max(128),
  signOutOtherSessions: z.boolean().optional().default(true),
});

export const albumCreateSchema = z.object({
  name: z.string().trim().min(1, "Album name is required").max(120),
  description: z.string().trim().max(500).optional().nullable(),
  coverMediaId: z.string().regex(UUID_REGEX, "Invalid cover media ID").optional().nullable(),
});

export const albumUpdateSchema = z.object({
  name: z.string().trim().min(1, "Album name is required").max(120).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  coverMediaId: z.string().regex(UUID_REGEX, "Invalid cover media ID").optional().nullable(),
});

export const albumMediaMutationSchema = z.object({
  mediaIds: z
    .array(z.string().regex(UUID_REGEX, "Invalid media ID"))
    .min(1, "Select at least one item")
    .max(100),
});

export const mediaPatchSchema = z.object({
  fileName: z.string().trim().min(1).max(200).optional(),
  albumId: z.string().regex(UUID_REGEX, "Invalid album ID").nullable().optional(),
  capturedAt: z.string().datetime({ offset: true }).nullable().optional(),
});

export const uploadInitSchema = z.object({
  fileName: z.string().trim().min(1, "File name is required").max(255),
  mimeType: z.string().trim().min(1, "MIME type is required").max(120),
  fileSize: z.number().int().positive("File cannot be empty"),
  albumId: z.string().regex(UUID_REGEX, "Invalid album ID").optional().nullable(),
  capturedAt: z.string().optional().nullable(),
  width: z.number().int().positive().max(50000).optional().nullable(),
  height: z.number().int().positive().max(50000).optional().nullable(),
  durationSeconds: z.number().nonnegative().max(86400).optional().nullable(),
});

export const specialDateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  note: z.string().trim().max(400).optional().nullable(),
});
