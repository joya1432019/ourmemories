export interface ClientUser {
  id: string;
  username: string;
  displayName: string;
  createdAt?: string;
}

export interface MediaItem {
  id: string;
  driveFileId: string;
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
  ownerEmail: string | null;
  accountEmail: string | null;
  canManageStorage: boolean;
  scope: string | null;
  folders: {
    rootFolderId: string;
    photosFolderId: string;
    videosFolderId: string;
    albumsFolderId: string;
    thumbnailsFolderId: string;
  } | null;
  quota: {
    limit: number | null;
    usage: number | null;
    usageInDrive: number | null;
    usageInDriveTrash: number | null;
  } | null;
  error: string | null;
  updatedAt: string | null;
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
  driveFileId: string;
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
