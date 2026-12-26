export function getAppUrl(): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return "http://localhost:3000";
}

export function getTokenEncryptionKey(): Buffer {
  const hex = process.env.TOKEN_ENCRYPTION_KEY?.trim();
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(
      "TOKEN_ENCRYPTION_KEY must be a 64-character hex string (32 bytes). Generate one with: openssl rand -hex 32"
    );
  }
  return Buffer.from(hex, "hex");
}

export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error(
      "SESSION_SECRET must be set (recommended: 64-character hex string from openssl rand -hex 32)."
    );
  }
  return secret;
}

export function getGoogleOAuthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI?.trim() ||
    `${getAppUrl()}/api/drive/oauth/callback`;
  const rootFolderName =
    process.env.GOOGLE_DRIVE_ROOT_FOLDER_NAME?.trim() || "OUR_MEMORIES_STORAGE";
  const ownerEmail =
    process.env.GOOGLE_DRIVE_OWNER_EMAIL?.trim().toLowerCase() || null;
  const adminUsername =
    process.env.GOOGLE_DRIVE_ADMIN_USERNAME?.trim().toLowerCase() ||
    process.env.OWNER_USER1_USERNAME?.trim().toLowerCase() ||
    "jothi";

  return {
    clientId,
    clientSecret,
    redirectUri,
    rootFolderName,
    ownerEmail,
    adminUsername,
    isConfigured: Boolean(clientId && clientSecret),
  };
}

export function canManageDriveStorage(username: string): boolean {
  const { adminUsername } = getGoogleOAuthConfig();
  return username.trim().toLowerCase() === adminUsername;
}

export function getUploadLimits() {
  const maxImageMb = Number(process.env.MAX_IMAGE_SIZE_MB || "50");
  const maxVideoMb = Number(process.env.MAX_VIDEO_SIZE_MB || "2048");
  return {
    maxImageBytes:
      (Number.isFinite(maxImageMb) && maxImageMb > 0 ? maxImageMb : 50) *
      1024 *
      1024,
    maxVideoBytes:
      (Number.isFinite(maxVideoMb) && maxVideoMb > 0 ? maxVideoMb : 2048) *
      1024 *
      1024,
    // 3 MiB = 12 * 256 KiB (Google Drive resumable requirement & safely < Vercel 4.5 MB cap)
    chunkSizeBytes: 3 * 1024 * 1024,
  };
}

export function isProductionCookieSecure(): boolean {
  if (process.env.NODE_ENV === "production") {
    return getAppUrl().startsWith("https://");
  }
  return false;
}
