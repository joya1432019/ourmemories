export interface ClientUser {
  id: string;
  username: string;
  displayName: string;
  createdAt?: string;
}

export interface MediaItem {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  mediaType: "photo" | "video";
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  capturedAt: string | null;
  createdAt: string;
  albumId: string | null;
  albumName: string | null;
  uploadedBy: {
    id: string;
    username: string;
    displayName: string;
  };
  isFavorite: boolean;
  thumbnailUrl: string;
  streamUrl: string;
  downloadUrl: string;
}

export interface AlbumSummary {
  id: string;
  name: string;
  description: string | null;
  coverMediaId: string | null;
  coverUrl: string | null;
  /** Up to two further images, shown behind the cover. */
  previewUrls: string[];
  itemCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SpecialDateItem {
  id: string;
  title: string;
  date: string;
  note: string | null;
  createdByName: string;
  createdAt: string;
}

export interface DriveStatusPayload {
  configured: boolean;
  connected: boolean;
  canManageStorage: boolean;
  /** Only sent to the account that manages storage. */
  ownerEmail: string | null;
  quota: {
    limit: number | null;
    usage: number | null;
    usageInDriveTrash: number | null;
  } | null;
  error: string | null;
}

export interface MediaPage {
  items: MediaItem[];
  total: number;
  hasMore: boolean;
}

export interface MediaMonth {
  /** YYYY-MM in the viewer's time zone. */
  month: string;
  count: number;
  coverUrl: string;
}

export interface SessionInfo {
  id: string;
  device: string;
  lastSeenAt: string;
  createdAt: string;
  current: boolean;
}

export interface ActivityItem {
  id: string;
  action: string;
  targetType: string;
  summary: string;
  createdAt: string;
  actorName: string;
}

export interface UploaderBreakdownItem {
  userId: string;
  displayName: string;
  username: string;
  count: number;
  bytes: number;
}

export interface TrashedMediaItem {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  mediaType: "photo" | "video";
  durationSeconds: number | null;
  deletedAt: string;
  createdAt: string;
  daysRemaining: number;
  uploaderName: string;
  thumbnailUrl: string;
}
