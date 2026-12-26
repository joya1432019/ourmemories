import {
  pgTable,
  uuid,
  text,
  bigint,
  boolean,
  integer,
  doublePrecision,
  timestamp,
  date,
  uniqueIndex,
  index,
  check,
  primaryKey,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// ---------------------------------------------------------------------------
// users — Strictly capped at 2 rows via PostgreSQL trigger in 0001_init.sql
// ---------------------------------------------------------------------------
export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  displayName: text("display_name").notNull(),
  avatarDriveFileId: text("avatar_drive_file_id"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// ---------------------------------------------------------------------------
// sessions — Opaque random tokens stored strictly as SHA-256 hashes
// ---------------------------------------------------------------------------
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sessionTokenHash: text("session_token_hash").notNull().unique(),
    rememberMe: boolean("remember_me").default(false).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("sessions_user_id_idx").on(table.userId),
    index("sessions_expires_at_idx").on(table.expiresAt),
  ]
);

// ---------------------------------------------------------------------------
// albums — Shared collections (deleting an album never deletes its media)
// ---------------------------------------------------------------------------
export const albums = pgTable(
  "albums",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    description: text("description"),
    coverMediaId: uuid("cover_media_id"),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("albums_created_at_idx").on(table.createdAt)]
);

// ---------------------------------------------------------------------------
// media — Metadata only. Actual bytes live exclusively in private Google Drive.
// ---------------------------------------------------------------------------
export const media = pgTable(
  "media",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    driveFileId: text("drive_file_id").notNull().unique(),
    driveThumbnailFileId: text("drive_thumbnail_file_id"),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    fileSize: bigint("file_size", { mode: "number" }).notNull(),
    mediaType: text("media_type").notNull(), // 'photo' | 'video'
    width: integer("width"),
    height: integer("height"),
    durationSeconds: doublePrecision("duration_seconds"),
    capturedAt: timestamp("captured_at", { withTimezone: true }),
    uploadedBy: uuid("uploaded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    albumId: uuid("album_id").references(() => albums.id, {
      onDelete: "set null",
    }),
    storageFolderId: text("storage_folder_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedBy: uuid("deleted_by").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    check("media_type_check", sql`${table.mediaType} IN ('photo', 'video')`),
    check("media_file_size_check", sql`${table.fileSize} >= 0`),
    index("media_active_type_created_idx").on(
      table.deletedAt,
      table.mediaType,
      table.createdAt
    ),
    index("media_album_id_idx").on(table.albumId),
    index("media_captured_at_idx").on(table.capturedAt),
    index("media_uploaded_by_idx").on(table.uploadedBy),
  ]
);

// ---------------------------------------------------------------------------
// album_media — Supports organizing media into one or more albums cleanly
// ---------------------------------------------------------------------------
export const albumMedia = pgTable(
  "album_media",
  {
    albumId: uuid("album_id")
      .notNull()
      .references(() => albums.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => media.id, { onDelete: "cascade" }),
    addedBy: uuid("added_by").references(() => users.id, {
      onDelete: "set null",
    }),
    addedAt: timestamp("added_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.albumId, table.mediaId] }),
    index("album_media_media_id_idx").on(table.mediaId),
  ]
);

// ---------------------------------------------------------------------------
// favorites — Per-user favorites
// ---------------------------------------------------------------------------
export const favorites = pgTable(
  "favorites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => media.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("favorites_user_media_uidx").on(table.userId, table.mediaId),
    index("favorites_media_id_idx").on(table.mediaId),
  ]
);

// ---------------------------------------------------------------------------
// oauth_credentials — Encrypted Google Drive tokens (AES-256-GCM at rest)
// ---------------------------------------------------------------------------
export const oauthCredentials = pgTable("oauth_credentials", {
  id: text("id").primaryKey(), // 'google_drive_primary'
  provider: text("provider").default("google_drive").notNull(),
  accountEmail: text("account_email"),
  encryptedRefreshToken: text("encrypted_refresh_token").notNull(),
  encryptedAccessToken: text("encrypted_access_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", {
    withTimezone: true,
  }),
  scope: text("scope"),
  rootFolderId: text("root_folder_id"),
  photosFolderId: text("photos_folder_id"),
  videosFolderId: text("videos_folder_id"),
  albumsFolderId: text("albums_folder_id"),
  thumbnailsFolderId: text("thumbnails_folder_id"),
  connectedBy: uuid("connected_by").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// ---------------------------------------------------------------------------
// upload_sessions — Tracks chunked resumable Drive uploads & retry state
// ---------------------------------------------------------------------------
export const uploadSessions = pgTable(
  "upload_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    fileSize: bigint("file_size", { mode: "number" }).notNull(),
    mediaType: text("media_type").notNull(),
    albumId: uuid("album_id").references(() => albums.id, {
      onDelete: "set null",
    }),
    storageFolderId: text("storage_folder_id").notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }),
    width: integer("width"),
    height: integer("height"),
    durationSeconds: doublePrecision("duration_seconds"),
    encryptedResumableUri: text("encrypted_resumable_uri").notNull(),
    bytesUploaded: bigint("bytes_uploaded", { mode: "number" })
      .default(0)
      .notNull(),
    status: text("status").default("pending").notNull(), // pending | uploading | completed | failed | cancelled
    driveFileId: text("drive_file_id"),
    mediaId: uuid("media_id").references(() => media.id, {
      onDelete: "set null",
    }),
    errorMessage: text("error_message"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    check(
      "upload_sessions_media_type_check",
      sql`${table.mediaType} IN ('photo', 'video')`
    ),
    check(
      "upload_sessions_status_check",
      sql`${table.status} IN ('pending', 'uploading', 'completed', 'failed', 'cancelled')`
    ),
    index("upload_sessions_user_status_idx").on(table.userId, table.status),
  ]
);

// ---------------------------------------------------------------------------
// auth_rate_limits — Persistent brute-force protection across cold starts
// ---------------------------------------------------------------------------
export const authRateLimits = pgTable("auth_rate_limits", {
  key: text("key").primaryKey(),
  attemptCount: integer("attempt_count").default(0).notNull(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
});

// ---------------------------------------------------------------------------
// special_dates — Milestones displayed on the Timeline page
// ---------------------------------------------------------------------------
export const specialDates = pgTable(
  "special_dates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: text("title").notNull(),
    date: date("date").notNull(),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("special_dates_date_idx").on(table.date)]
);

// ---------------------------------------------------------------------------
// activity_logs — Non-sensitive audit feed for Dashboard recent activity
// ---------------------------------------------------------------------------
export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("activity_logs_created_at_idx").on(table.createdAt)]
);
