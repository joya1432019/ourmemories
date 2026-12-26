import { google } from "googleapis";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { oauthCredentials } from "@/db/schema";
import { decryptSecret, encryptSecret } from "./crypto";
import { getGoogleOAuthConfig } from "./env";
import { logger } from "./logger";

export const OAUTH_RECORD_ID = "google_drive_primary";

export const DRIVE_OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/drive.file",
  "openid",
  "email",
];

export interface DriveFolderMap {
  rootFolderId: string;
  photosFolderId: string;
  videosFolderId: string;
  albumsFolderId: string;
  thumbnailsFolderId: string;
}

export interface DriveConnectionStatus {
  configured: boolean;
  connected: boolean;
  ownerEmail: string | null;
  accountEmail: string | null;
  canManageStorage: boolean;
  scope: string | null;
  folders: DriveFolderMap | null;
  quota: {
    limit: number | null;
    usage: number | null;
    usageInDrive: number | null;
    usageInDriveTrash: number | null;
  } | null;
  error: string | null;
  updatedAt: string | null;
}

export class DriveNotConnectedError extends Error {
  constructor(
    message = "Shared Google Drive storage has not been authorized by the vault owner yet."
  ) {
    super(message);
    this.name = "DriveNotConnectedError";
  }
}

export class DriveOwnerMismatchError extends Error {
  constructor(expectedEmail: string) {
    super(
      `Only the designated owner Google account (${expectedEmail}) can authorize shared storage.`
    );
    this.name = "DriveOwnerMismatchError";
  }
}

export class DriveApiError extends Error {
  status: number;
  retryable: boolean;
  constructor(message: string, status = 502, retryable = false) {
    super(message);
    this.name = "DriveApiError";
    this.status = status;
    this.retryable = retryable;
  }
}

function getHttpStatus(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const e = err as { code?: unknown; status?: unknown; response?: { status?: unknown } };
  if (typeof e.status === "number") return e.status;
  if (typeof e.code === "number") return e.code;
  if (typeof e.response?.status === "number") return e.response.status;
  return null;
}

function isRetryableStatus(status: number | null): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

export async function withDriveRetry<T>(
  label: string,
  fn: () => Promise<T>,
  maxAttempts = 4
): Promise<T> {
  let attempt = 0;
  let lastError: unknown;
  while (attempt < maxAttempts) {
    attempt++;
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const status = getHttpStatus(err);
      const retryable = isRetryableStatus(status);
      if (!retryable || attempt >= maxAttempts) {
        logger.error("drive.operation_failed", {
          label,
          attempt,
          status,
          error: err,
        });
        throw err;
      }
      const delayMs = Math.min(8000, 350 * Math.pow(2, attempt - 1)) + Math.floor(Math.random() * 250);
      logger.warn("drive.operation_retry", { label, attempt, status, delayMs });
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

export function createOAuthClient() {
  const { clientId, clientSecret, redirectUri, isConfigured } = getGoogleOAuthConfig();
  if (!isConfigured || !clientId || !clientSecret) {
    throw new Error(
      "Google OAuth credentials are missing. Configure GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET."
    );
  }
  return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

export function buildGoogleOAuthUrl(state: string): string {
  const oauth2 = createOAuthClient();
  const { ownerEmail } = getGoogleOAuthConfig();
  return oauth2.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: true,
    scope: DRIVE_OAUTH_SCOPES,
    ...(ownerEmail ? { login_hint: ownerEmail } : {}),
    state,
  });
}

async function getStoredCredentials() {
  const db = getDb();
  const rows = await db
    .select()
    .from(oauthCredentials)
    .where(eq(oauthCredentials.id, OAUTH_RECORD_ID))
    .limit(1);
  if (rows[0]) return rows[0];

  // Optional one-time env bootstrap: if owner set GOOGLE_REFRESH_TOKEN in env
  // and DB has no row yet, encrypt and persist it into oauth_credentials once.
  const envRefreshToken = process.env.GOOGLE_REFRESH_TOKEN?.trim();
  const { isConfigured } = getGoogleOAuthConfig();
  if (envRefreshToken && isConfigured) {
    try {
      await saveOAuthTokensAndProvisionFolders({ refreshToken: envRefreshToken });
      const seeded = await db
        .select()
        .from(oauthCredentials)
        .where(eq(oauthCredentials.id, OAUTH_RECORD_ID))
        .limit(1);
      return seeded[0] ?? null;
    } catch (err) {
      logger.error("drive.env_bootstrap_failed", { error: err });
      return null;
    }
  }
  return null;
}

export async function getAuthenticatedDriveContext(): Promise<{
  accessToken: string;
  drive: ReturnType<typeof google.drive>;
  folders: DriveFolderMap | null;
  accountEmail: string | null;
}> {
  const creds = await getStoredCredentials();
  if (!creds) {
    throw new DriveNotConnectedError();
  }

  const refreshToken = decryptSecret(creds.encryptedRefreshToken);
  const oauth2 = createOAuthClient();
  oauth2.setCredentials({ refresh_token: refreshToken });

  let accessToken: string | null = null;
  const nowMs = Date.now();
  if (
    creds.encryptedAccessToken &&
    creds.accessTokenExpiresAt &&
    creds.accessTokenExpiresAt.getTime() - nowMs > 60_000
  ) {
    try {
      accessToken = decryptSecret(creds.encryptedAccessToken);
      oauth2.setCredentials({
        refresh_token: refreshToken,
        access_token: accessToken,
        expiry_date: creds.accessTokenExpiresAt.getTime(),
      });
    } catch {
      accessToken = null;
    }
  }

  if (!accessToken) {
    try {
      const tokenRes = await oauth2.getAccessToken();
      if (!tokenRes.token) {
        throw new DriveApiError("Unable to refresh Google access token.", 502, true);
      }
      accessToken = tokenRes.token;
      const expiryDate =
        oauth2.credentials.expiry_date ?? Date.now() + 50 * 60 * 1000;
      const db = getDb();
      await db
        .update(oauthCredentials)
        .set({
          encryptedAccessToken: encryptSecret(accessToken),
          accessTokenExpiresAt: new Date(expiryDate),
          updatedAt: new Date(),
        })
        .where(eq(oauthCredentials.id, OAUTH_RECORD_ID));
    } catch (err) {
      logger.error("drive.token_refresh_failed", { error: err });
      throw new DriveApiError(
        "Google Drive authorization expired or was revoked. Please reconnect in Settings.",
        401,
        false
      );
    }
  }

  const folders: DriveFolderMap | null =
    creds.rootFolderId &&
    creds.photosFolderId &&
    creds.videosFolderId &&
    creds.albumsFolderId &&
    creds.thumbnailsFolderId
      ? {
          rootFolderId: creds.rootFolderId,
          photosFolderId: creds.photosFolderId,
          videosFolderId: creds.videosFolderId,
          albumsFolderId: creds.albumsFolderId,
          thumbnailsFolderId: creds.thumbnailsFolderId,
        }
      : null;

  return {
    accessToken,
    drive: google.drive({ version: "v3", auth: oauth2 }),
    folders,
    accountEmail: creds.accountEmail,
  };
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function ensureFolder(
  drive: ReturnType<typeof google.drive>,
  name: string,
  parentId?: string
): Promise<string> {
  const safeName = escapeDriveQueryValue(name);
  const parentClause = parentId
    ? `and '${escapeDriveQueryValue(parentId)}' in parents`
    : "and 'root' in parents";

  const existing = await withDriveRetry("folder.find", () =>
    drive.files.list({
      q: `mimeType = 'application/vnd.google-apps.folder' and name = '${safeName}' and trashed = false ${parentClause}`,
      fields: "files(id, name)",
      spaces: "drive",
      pageSize: 5,
    })
  );

  const first = existing.data.files?.[0];
  if (first?.id) return first.id;

  const created = await withDriveRetry("folder.create", () =>
    drive.files.create({
      requestBody: {
        name,
        mimeType: "application/vnd.google-apps.folder",
        ...(parentId ? { parents: [parentId] } : {}),
      },
      fields: "id",
    })
  );

  if (!created.data.id) {
    throw new DriveApiError(`Failed to create Drive folder: ${name}`, 502);
  }
  return created.data.id;
}

export async function ensureDriveFolderStructure(
  drive: ReturnType<typeof google.drive>
): Promise<DriveFolderMap> {
  const { rootFolderName } = getGoogleOAuthConfig();
  const rootFolderId = await ensureFolder(drive, rootFolderName);
  const [photosFolderId, videosFolderId, albumsFolderId, thumbnailsFolderId] =
    await Promise.all([
      ensureFolder(drive, "Photos", rootFolderId),
      ensureFolder(drive, "Videos", rootFolderId),
      ensureFolder(drive, "Albums", rootFolderId),
      ensureFolder(drive, "Thumbnails", rootFolderId),
    ]);

  return {
    rootFolderId,
    photosFolderId,
    videosFolderId,
    albumsFolderId,
    thumbnailsFolderId,
  };
}

export async function saveOAuthTokensAndProvisionFolders(params: {
  refreshToken: string;
  accessToken?: string | null;
  expiryDate?: number | null;
  scope?: string | null;
  connectedBy?: string | null;
}): Promise<{ accountEmail: string | null; folders: DriveFolderMap }> {
  const oauth2 = createOAuthClient();
  oauth2.setCredentials({
    refresh_token: params.refreshToken,
    ...(params.accessToken ? { access_token: params.accessToken } : {}),
    ...(params.expiryDate ? { expiry_date: params.expiryDate } : {}),
  });

  const drive = google.drive({ version: "v3", auth: oauth2 });
  const about = await withDriveRetry("about.get", () =>
    drive.about.get({ fields: "user(emailAddress,displayName)" })
  );
  const accountEmail = about.data.user?.emailAddress?.toLowerCase() ?? null;
  const { ownerEmail } = getGoogleOAuthConfig();

  // Strictly enforce single-owner Google Drive vault when GOOGLE_DRIVE_OWNER_EMAIL is set
  if (ownerEmail && accountEmail !== ownerEmail) {
    logger.warn("drive.oauth_wrong_account_rejected", {
      expectedOwner: ownerEmail,
      receivedAccount: accountEmail,
    });
    throw new DriveOwnerMismatchError(ownerEmail);
  }

  const folders = await ensureDriveFolderStructure(drive);

  const db = getDb();
  await db
    .insert(oauthCredentials)
    .values({
      id: OAUTH_RECORD_ID,
      provider: "google_drive",
      accountEmail,
      encryptedRefreshToken: encryptSecret(params.refreshToken),
      encryptedAccessToken: params.accessToken
        ? encryptSecret(params.accessToken)
        : null,
      accessTokenExpiresAt: params.expiryDate
        ? new Date(params.expiryDate)
        : null,
      scope: params.scope ?? DRIVE_OAUTH_SCOPES.join(" "),
      rootFolderId: folders.rootFolderId,
      photosFolderId: folders.photosFolderId,
      videosFolderId: folders.videosFolderId,
      albumsFolderId: folders.albumsFolderId,
      thumbnailsFolderId: folders.thumbnailsFolderId,
      connectedBy: params.connectedBy ?? null,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: oauthCredentials.id,
      set: {
        accountEmail,
        encryptedRefreshToken: encryptSecret(params.refreshToken),
        encryptedAccessToken: params.accessToken
          ? encryptSecret(params.accessToken)
          : null,
        accessTokenExpiresAt: params.expiryDate
          ? new Date(params.expiryDate)
          : null,
        scope: params.scope ?? DRIVE_OAUTH_SCOPES.join(" "),
        rootFolderId: folders.rootFolderId,
        photosFolderId: folders.photosFolderId,
        videosFolderId: folders.videosFolderId,
        albumsFolderId: folders.albumsFolderId,
        thumbnailsFolderId: folders.thumbnailsFolderId,
        connectedBy: params.connectedBy ?? null,
        updatedAt: new Date(),
      },
    });

  return { accountEmail, folders };
}

export async function getEnsureFolders(): Promise<{
  accessToken: string;
  drive: ReturnType<typeof google.drive>;
  folders: DriveFolderMap;
}> {
  const ctx = await getAuthenticatedDriveContext();
  if (ctx.folders) {
    return {
      accessToken: ctx.accessToken,
      drive: ctx.drive,
      folders: ctx.folders,
    };
  }
  const folders = await ensureDriveFolderStructure(ctx.drive);
  const db = getDb();
  await db
    .update(oauthCredentials)
    .set({
      rootFolderId: folders.rootFolderId,
      photosFolderId: folders.photosFolderId,
      videosFolderId: folders.videosFolderId,
      albumsFolderId: folders.albumsFolderId,
      thumbnailsFolderId: folders.thumbnailsFolderId,
      updatedAt: new Date(),
    })
    .where(eq(oauthCredentials.id, OAUTH_RECORD_ID));

  return { accessToken: ctx.accessToken, drive: ctx.drive, folders };
}

export async function getDriveConnectionStatus(
  canManageStorage = false
): Promise<DriveConnectionStatus> {
  const { isConfigured, ownerEmail } = getGoogleOAuthConfig();
  let creds;
  try {
    creds = await getStoredCredentials();
  } catch (err) {
    logger.error("drive.status_db_error", { error: err });
    return {
      configured: isConfigured,
      connected: false,
      ownerEmail,
      accountEmail: null,
      canManageStorage,
      scope: null,
      folders: null,
      quota: null,
      error: "Database unavailable while checking storage status.",
      updatedAt: null,
    };
  }

  if (!creds) {
    return {
      configured: isConfigured,
      connected: false,
      ownerEmail,
      accountEmail: null,
      canManageStorage,
      scope: null,
      folders: null,
      quota: null,
      error: null,
      updatedAt: null,
    };
  }

  const folders: DriveFolderMap | null =
    creds.rootFolderId &&
    creds.photosFolderId &&
    creds.videosFolderId &&
    creds.albumsFolderId &&
    creds.thumbnailsFolderId
      ? {
          rootFolderId: creds.rootFolderId,
          photosFolderId: creds.photosFolderId,
          videosFolderId: creds.videosFolderId,
          albumsFolderId: creds.albumsFolderId,
          thumbnailsFolderId: creds.thumbnailsFolderId,
        }
      : null;

  try {
    const ctx = await getAuthenticatedDriveContext();
    const about = await withDriveRetry(
      "about.quota",
      () => ctx.drive.about.get({ fields: "user(emailAddress),storageQuota" }),
      2
    );
    const q = about.data.storageQuota;
    return {
      configured: isConfigured,
      connected: true,
      ownerEmail,
      accountEmail: about.data.user?.emailAddress ?? creds.accountEmail,
      canManageStorage,
      scope: creds.scope,
      folders,
      quota: q
        ? {
            limit: q.limit ? Number(q.limit) : null,
            usage: q.usage ? Number(q.usage) : null,
            usageInDrive: q.usageInDrive ? Number(q.usageInDrive) : null,
            usageInDriveTrash: q.usageInDriveTrash
              ? Number(q.usageInDriveTrash)
              : null,
          }
        : null,
      error: null,
      updatedAt: creds.updatedAt.toISOString(),
    };
  } catch (err) {
    return {
      configured: isConfigured,
      connected: false,
      ownerEmail,
      accountEmail: creds.accountEmail,
      canManageStorage,
      scope: creds.scope,
      folders,
      quota: null,
      error:
        err instanceof Error
          ? err.message
          : "Unable to reach Google Drive right now.",
      updatedAt: creds.updatedAt.toISOString(),
    };
  }
}

export async function disconnectDrive(): Promise<void> {
  const db = getDb();
  const creds = await getStoredCredentials();
  if (creds) {
    try {
      const refreshToken = decryptSecret(creds.encryptedRefreshToken);
      const oauth2 = createOAuthClient();
      await oauth2.revokeToken(refreshToken).catch(() => undefined);
    } catch {
      // Proceed to wipe local DB credential even if remote revoke fails
    }
  }
  await db.delete(oauthCredentials).where(eq(oauthCredentials.id, OAUTH_RECORD_ID));
}

// ---------------------------------------------------------------------------
// Resumable Upload Protocol (Google Drive API v3)
// ---------------------------------------------------------------------------
export async function initiateResumableUpload(params: {
  fileName: string;
  mimeType: string;
  fileSize: number;
  parentFolderId: string;
}): Promise<string> {
  const { accessToken } = await getAuthenticatedDriveContext();
  const url =
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,parents";

  const res = await withDriveRetry("upload.init", async () => {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": params.mimeType,
        "X-Upload-Content-Length": String(params.fileSize),
      },
      body: JSON.stringify({
        name: params.fileName,
        mimeType: params.mimeType,
        parents: [params.parentFolderId],
      }),
    });
    if (!response.ok) {
      await response.text().catch(() => "");
      throw new DriveApiError(
        `Google Drive refused upload session (${response.status}).`,
        response.status,
        isRetryableStatus(response.status)
      );
    }
    return response;
  });

  const location = res.headers.get("location");
  if (!location || !location.startsWith("https://www.googleapis.com/upload/drive/v3/")) {
    throw new DriveApiError("Google Drive did not return a valid resumable upload URL.", 502);
  }
  return location;
}

export interface ChunkUploadResult {
  completed: boolean;
  bytesCommitted: number;
  driveFile?: {
    id: string;
    name: string;
    mimeType: string;
    size: number;
  };
}

function parseCommittedEndByte(rangeHeader: string | null): number {
  // Format: "bytes=0-1048575"
  if (!rangeHeader) return 0;
  const match = /bytes=\d+-(\d+)/i.exec(rangeHeader);
  if (!match?.[1]) return 0;
  return Number(match[1]) + 1;
}

export async function uploadResumableChunk(params: {
  resumableUri: string;
  chunk: Buffer;
  start: number;
  end: number; // inclusive
  total: number;
  mimeType: string;
}): Promise<ChunkUploadResult> {
  const { accessToken } = await getAuthenticatedDriveContext();
  const contentRange = `bytes ${params.start}-${params.end}/${params.total}`;

  const res = await fetch(params.resumableUri, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": params.mimeType,
      "Content-Length": String(params.chunk.byteLength),
      "Content-Range": contentRange,
    },
    body: new Uint8Array(params.chunk),
  });

  if (res.status === 308) {
    return {
      completed: false,
      bytesCommitted: parseCommittedEndByte(res.headers.get("range")),
    };
  }

  if (res.status === 200 || res.status === 201) {
    const data = (await res.json()) as {
      id: string;
      name: string;
      mimeType: string;
      size?: string;
    };
    return {
      completed: true,
      bytesCommitted: params.total,
      driveFile: {
        id: data.id,
        name: data.name,
        mimeType: data.mimeType,
        size: data.size ? Number(data.size) : params.total,
      },
    };
  }

  if (res.status === 404 || res.status === 410) {
    throw new DriveApiError(
      "Upload session expired on Google Drive. Please restart this upload.",
      410,
      false
    );
  }

  throw new DriveApiError(
    `Google Drive chunk upload failed (${res.status}).`,
    res.status,
    isRetryableStatus(res.status)
  );
}

export async function queryResumableUploadStatus(params: {
  resumableUri: string;
  total: number;
}): Promise<{ expired: boolean; completed: boolean; bytesCommitted: number; driveFileId?: string }> {
  const { accessToken } = await getAuthenticatedDriveContext();
  const res = await fetch(params.resumableUri, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Length": "0",
      "Content-Range": `bytes */${params.total}`,
    },
  });

  if (res.status === 308) {
    return {
      expired: false,
      completed: false,
      bytesCommitted: parseCommittedEndByte(res.headers.get("range")),
    };
  }
  if (res.status === 200 || res.status === 201) {
    const data = (await res.json().catch(() => ({}))) as { id?: string };
    return {
      expired: false,
      completed: true,
      bytesCommitted: params.total,
      driveFileId: data.id,
    };
  }
  if (res.status === 404 || res.status === 410) {
    return { expired: true, completed: false, bytesCommitted: 0 };
  }
  throw new DriveApiError(`Unable to query upload status (${res.status}).`, res.status, isRetryableStatus(res.status));
}

export async function cancelResumableUpload(resumableUri: string): Promise<void> {
  try {
    const { accessToken } = await getAuthenticatedDriveContext();
    await fetch(resumableUri, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch (err) {
    logger.warn("drive.cancel_upload_warning", { error: err });
  }
}

export async function uploadThumbnailBuffer(params: {
  fileName: string;
  mimeType: string;
  data: Buffer;
  thumbnailsFolderId: string;
}): Promise<string> {
  const { accessToken } = await getAuthenticatedDriveContext();
  const boundary = `om_thumb_${Date.now().toString(16)}`;
  const metadata = JSON.stringify({
    name: params.fileName,
    mimeType: params.mimeType,
    parents: [params.thumbnailsFolderId],
  });

  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${params.mimeType}\r\n\r\n`,
      "utf8"
    ),
    params.data,
    Buffer.from(`\r\n--${boundary}--`, "utf8"),
  ]);

  const res = await withDriveRetry("thumbnail.upload", async () => {
    const response = await fetch(
      "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": `multipart/related; boundary=${boundary}`,
          "Content-Length": String(body.byteLength),
        },
        body: new Uint8Array(body),
      }
    );
    if (!response.ok) {
      throw new DriveApiError(
        `Thumbnail upload failed (${response.status}).`,
        response.status,
        isRetryableStatus(response.status)
      );
    }
    return response;
  });

  const json = (await res.json()) as { id: string };
  return json.id;
}

export async function streamDriveFile(
  driveFileId: string,
  rangeHeader?: string | null
): Promise<Response> {
  const { accessToken } = await getAuthenticatedDriveContext();
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
    driveFileId
  )}?alt=media`;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
  };
  if (rangeHeader) {
    headers.Range = rangeHeader;
  }

  return withDriveRetry("file.stream", async () => {
    const response = await fetch(url, { headers });
    if (isRetryableStatus(response.status)) {
      throw new DriveApiError("Drive stream temporarily unavailable.", response.status, true);
    }
    return response;
  }, 3);
}

export async function fetchDriveThumbnailFallback(
  driveFileId: string
): Promise<Response | null> {
  const { accessToken, drive } = await getAuthenticatedDriveContext();
  const meta = await withDriveRetry(
    "file.thumbnail_meta",
    () => drive.files.get({ fileId: driveFileId, fields: "thumbnailLink" }),
    2
  );
  const link = meta.data.thumbnailLink;
  if (!link) return null;
  const response = await fetch(link, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) return null;
  return response;
}

/**
 * Moves a file in Google Drive to Trash (recoverable for 30 days).
 * NEVER performs permanent deletion.
 */
export async function trashDriveFile(driveFileId: string): Promise<void> {
  const { drive } = await getAuthenticatedDriveContext();
  await withDriveRetry("file.trash", () =>
    drive.files.update({
      fileId: driveFileId,
      requestBody: { trashed: true },
      fields: "id,trashed",
    })
  );
}

/**
 * Restores a file from Google Drive Trash back into OUR_MEMORIES_STORAGE.
 */
export async function restoreDriveFile(driveFileId: string): Promise<void> {
  const { drive } = await getAuthenticatedDriveContext();
  await withDriveRetry("file.restore", () =>
    drive.files.update({
      fileId: driveFileId,
      requestBody: { trashed: false },
      fields: "id,trashed",
    })
  );
}
