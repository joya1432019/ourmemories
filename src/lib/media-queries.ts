import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  isNotNull,
  or,
  sql,
} from "drizzle-orm";
import { getDb } from "@/db";
import {
  activityLogs,
  albumMedia,
  albums,
  favorites,
  media,
  specialDates,
  users,
} from "@/db/schema";

export interface MediaItemDTO {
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

export interface MediaListQuery {
  userId: string;
  type?: "photo" | "video" | "all";
  search?: string;
  sort?: "newest" | "oldest" | "name_asc" | "name_desc" | "size_desc" | "captured_desc";
  favoritesOnly?: boolean;
  albumId?: string;
  page?: number;
  limit?: number;
}

export async function listMediaItems(query: MediaListQuery): Promise<{
  items: MediaItemDTO[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}> {
  const db = getDb();
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(60, Math.max(1, query.limit ?? 24));
  const offset = (page - 1) * limit;

  const conditions = [isNull(media.deletedAt)];

  if (query.type === "photo" || query.type === "video") {
    conditions.push(eq(media.mediaType, query.type));
  }

  if (query.search?.trim()) {
    const pattern = `%${query.search.trim().replace(/[%_\\]/g, "\\$&")}%`;
    conditions.push(ilike(media.fileName, pattern));
  }

  if (query.albumId) {
    const matchingLinks = await db
      .select({ mediaId: albumMedia.mediaId })
      .from(albumMedia)
      .where(eq(albumMedia.albumId, query.albumId));
    const linkIds = matchingLinks.map((r) => r.mediaId);
    if (linkIds.length > 0) {
      const orClause = or(
        eq(media.albumId, query.albumId),
        inArray(media.id, linkIds)
      );
      if (orClause) conditions.push(orClause);
    } else {
      conditions.push(eq(media.albumId, query.albumId));
    }
  }

  if (query.favoritesOnly) {
    const favRows = await db
      .select({ mediaId: favorites.mediaId })
      .from(favorites)
      .where(eq(favorites.userId, query.userId));
    const favIds = favRows.map((r) => r.mediaId);
    if (favIds.length === 0) {
      return { items: [], total: 0, page, limit, hasMore: false };
    }
    conditions.push(inArray(media.id, favIds));
  }

  const whereClause = and(...conditions);

  const countRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(media)
    .where(whereClause);
  const total = countRows[0]?.count ?? 0;

  let orderClause;
  switch (query.sort) {
    case "oldest":
      orderClause = asc(media.createdAt);
      break;
    case "name_asc":
      orderClause = asc(media.fileName);
      break;
    case "name_desc":
      orderClause = desc(media.fileName);
      break;
    case "size_desc":
      orderClause = desc(media.fileSize);
      break;
    case "captured_desc":
      orderClause = sql`COALESCE(${media.capturedAt}, ${media.createdAt}) DESC`;
      break;
    case "newest":
    default:
      orderClause = desc(media.createdAt);
      break;
  }

  const rows = await db
    .select({
      id: media.id,
      driveFileId: media.driveFileId,
      fileName: media.fileName,
      mimeType: media.mimeType,
      fileSize: media.fileSize,
      mediaType: media.mediaType,
      width: media.width,
      height: media.height,
      durationSeconds: media.durationSeconds,
      capturedAt: media.capturedAt,
      createdAt: media.createdAt,
      albumId: media.albumId,
      albumName: albums.name,
      uploaderId: users.id,
      uploaderUsername: users.username,
      uploaderDisplayName: users.displayName,
    })
    .from(media)
    .innerJoin(users, eq(media.uploadedBy, users.id))
    .leftJoin(albums, eq(media.albumId, albums.id))
    .where(whereClause)
    .orderBy(orderClause)
    .limit(limit)
    .offset(offset);

  const mediaIds = rows.map((r) => r.id);
  const favSet = new Set<string>();
  if (mediaIds.length > 0) {
    const userFavs = await db
      .select({ mediaId: favorites.mediaId })
      .from(favorites)
      .where(
        and(eq(favorites.userId, query.userId), inArray(favorites.mediaId, mediaIds))
      );
    for (const f of userFavs) favSet.add(f.mediaId);
  }

  const items: MediaItemDTO[] = rows.map((r) => ({
    id: r.id,
    driveFileId: r.driveFileId,
    fileName: r.fileName,
    mimeType: r.mimeType,
    fileSize: Number(r.fileSize),
    mediaType: r.mediaType === "video" ? "video" : "photo",
    width: r.width,
    height: r.height,
    durationSeconds: r.durationSeconds,
    capturedAt: r.capturedAt ? r.capturedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
    albumId: r.albumId,
    albumName: r.albumName ?? null,
    uploadedBy: {
      id: r.uploaderId,
      username: r.uploaderUsername,
      displayName: r.uploaderDisplayName,
    },
    isFavorite: favSet.has(r.id),
    thumbnailUrl: `/api/media/${r.id}/thumbnail`,
    streamUrl: `/api/media/${r.id}/stream`,
    downloadUrl: `/api/media/${r.id}/download`,
  }));

  return {
    items,
    total,
    page,
    limit,
    hasMore: offset + items.length < total,
  };
}

export async function getDashboardSummary(userId: string) {
  const db = getDb();

  const [counts] = await db
    .select({
      totalPhotos: sql<number>`count(*) filter (where ${media.mediaType} = 'photo')::int`,
      totalVideos: sql<number>`count(*) filter (where ${media.mediaType} = 'video')::int`,
      totalBytes: sql<string>`coalesce(sum(${media.fileSize}), 0)::text`,
    })
    .from(media)
    .where(isNull(media.deletedAt));

  const [albumCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(albums);

  const [trashRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(media)
    .where(isNotNull(media.deletedAt));

  const uploaderRows = await db
    .select({
      userId: users.id,
      displayName: users.displayName,
      username: users.username,
      count: sql<number>`count(${media.id})::int`,
      bytes: sql<string>`coalesce(sum(${media.fileSize}), 0)::text`,
    })
    .from(users)
    .leftJoin(
      media,
      and(eq(media.uploadedBy, users.id), isNull(media.deletedAt))
    )
    .groupBy(users.id, users.displayName, users.username)
    .orderBy(asc(users.createdAt));

  const earliestMilestoneRows = await db
    .select({
      title: specialDates.title,
      date: specialDates.date,
    })
    .from(specialDates)
    .orderBy(asc(specialDates.date))
    .limit(1);

  const recentMedia = await listMediaItems({
    userId,
    type: "all",
    sort: "newest",
    limit: 12,
    page: 1,
  });

  const featuredMedia = await listMediaItems({
    userId,
    type: "all",
    favoritesOnly: true,
    sort: "newest",
    limit: 8,
    page: 1,
  });

  const recentActivity = await db
    .select({
      id: activityLogs.id,
      action: activityLogs.action,
      targetType: activityLogs.targetType,
      summary: activityLogs.summary,
      createdAt: activityLogs.createdAt,
      userDisplayName: users.displayName,
    })
    .from(activityLogs)
    .leftJoin(users, eq(activityLogs.userId, users.id))
    .orderBy(desc(activityLogs.createdAt))
    .limit(10);

  // "On This Day" memories captured/uploaded around today's month & day (any year)
  const now = new Date();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  const onThisDayIds = await db
    .select({ id: media.id })
    .from(media)
    .where(
      and(
        isNull(media.deletedAt),
        sql`EXTRACT(MONTH FROM COALESCE(${media.capturedAt}, ${media.createdAt})) = ${month}`,
        sql`EXTRACT(DAY FROM COALESCE(${media.capturedAt}, ${media.createdAt})) = ${day}`,
        sql`EXTRACT(YEAR FROM COALESCE(${media.capturedAt}, ${media.createdAt})) < ${now.getFullYear()}`
      )
    )
    .limit(6);

  let onThisDayItems: MediaItemDTO[] = [];
  if (onThisDayIds.length > 0) {
    const ids = onThisDayIds.map((o) => o.id);
    const otdRows = await db
      .select({
        id: media.id,
        driveFileId: media.driveFileId,
        fileName: media.fileName,
        mimeType: media.mimeType,
        fileSize: media.fileSize,
        mediaType: media.mediaType,
        width: media.width,
        height: media.height,
        durationSeconds: media.durationSeconds,
        capturedAt: media.capturedAt,
        createdAt: media.createdAt,
        albumId: media.albumId,
        albumName: albums.name,
        uploaderId: users.id,
        uploaderUsername: users.username,
        uploaderDisplayName: users.displayName,
      })
      .from(media)
      .innerJoin(users, eq(media.uploadedBy, users.id))
      .leftJoin(albums, eq(media.albumId, albums.id))
      .where(inArray(media.id, ids))
      .orderBy(desc(media.createdAt));

    onThisDayItems = otdRows.map((r) => ({
      id: r.id,
      driveFileId: r.driveFileId,
      fileName: r.fileName,
      mimeType: r.mimeType,
      fileSize: Number(r.fileSize),
      mediaType: r.mediaType === "video" ? "video" : "photo",
      width: r.width,
      height: r.height,
      durationSeconds: r.durationSeconds,
      capturedAt: r.capturedAt ? r.capturedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
      albumId: r.albumId,
      albumName: r.albumName ?? null,
      uploadedBy: {
        id: r.uploaderId,
        username: r.uploaderUsername,
        displayName: r.uploaderDisplayName,
      },
      isFavorite: false,
      thumbnailUrl: `/api/media/${r.id}/thumbnail`,
      streamUrl: `/api/media/${r.id}/stream`,
      downloadUrl: `/api/media/${r.id}/download`,
    }));
  }

  const milestone = earliestMilestoneRows[0] ?? null;

  return {
    totalPhotos: counts?.totalPhotos ?? 0,
    totalVideos: counts?.totalVideos ?? 0,
    totalBytes: Number(counts?.totalBytes ?? "0"),
    totalAlbums: albumCount?.count ?? 0,
    trashCount: trashRow?.count ?? 0,
    uploaderBreakdown: uploaderRows.map((u) => ({
      userId: u.userId,
      displayName: u.displayName,
      username: u.username,
      count: u.count,
      bytes: Number(u.bytes),
    })),
    primaryMilestone: milestone
      ? { title: milestone.title, date: milestone.date }
      : null,
    onThisDay: onThisDayItems,
    recentMedia: recentMedia.items,
    featuredMedia:
      featuredMedia.items.length > 0
        ? featuredMedia.items
        : recentMedia.items.slice(0, 6),
    recentActivity: recentActivity.map((a) => ({
      id: a.id,
      action: a.action,
      targetType: a.targetType,
      summary: a.summary,
      createdAt: a.createdAt.toISOString(),
      actorName: a.userDisplayName ?? "System",
    })),
  };
}

export async function listTrashedMedia() {
  const db = getDb();
  const rows = await db
    .select({
      id: media.id,
      driveFileId: media.driveFileId,
      fileName: media.fileName,
      mimeType: media.mimeType,
      fileSize: media.fileSize,
      mediaType: media.mediaType,
      durationSeconds: media.durationSeconds,
      deletedAt: media.deletedAt,
      createdAt: media.createdAt,
      uploaderName: users.displayName,
    })
    .from(media)
    .innerJoin(users, eq(media.uploadedBy, users.id))
    .where(isNotNull(media.deletedAt))
    .orderBy(desc(media.deletedAt))
    .limit(100);

  const now = Date.now();
  return rows.map((r) => {
    const deletedMs = r.deletedAt ? r.deletedAt.getTime() : now;
    const elapsedDays = Math.floor((now - deletedMs) / (24 * 60 * 60 * 1000));
    return {
      id: r.id,
      driveFileId: r.driveFileId,
      fileName: r.fileName,
      mimeType: r.mimeType,
      fileSize: Number(r.fileSize),
      mediaType: (r.mediaType === "video" ? "video" : "photo") as "photo" | "video",
      durationSeconds: r.durationSeconds,
      deletedAt: r.deletedAt ? r.deletedAt.toISOString() : new Date().toISOString(),
      createdAt: r.createdAt.toISOString(),
      daysRemaining: Math.max(0, 30 - elapsedDays),
      uploaderName: r.uploaderName,
      thumbnailUrl: `/api/media/${r.id}/thumbnail?includeTrashed=1`,
    };
  });
}

export async function listAlbumsWithStats() {
  const db = getDb();
  const rows = await db
    .select({
      id: albums.id,
      name: albums.name,
      description: albums.description,
      coverMediaId: albums.coverMediaId,
      createdAt: albums.createdAt,
      updatedAt: albums.updatedAt,
    })
    .from(albums)
    .orderBy(desc(albums.updatedAt));

  const results = await Promise.all(
    rows.map(async (album) => {
      const linkRows = await db
        .select({ mediaId: albumMedia.mediaId })
        .from(albumMedia)
        .where(eq(albumMedia.albumId, album.id));
      const linkIds = linkRows.map((l) => l.mediaId);

      const whereClause =
        linkIds.length > 0
          ? and(
              isNull(media.deletedAt),
              or(eq(media.albumId, album.id), inArray(media.id, linkIds))
            )
          : and(isNull(media.deletedAt), eq(media.albumId, album.id));

      const [stat] = await db
        .select({
          count: sql<number>`count(*)::int`,
        })
        .from(media)
        .where(whereClause);

      let coverId = album.coverMediaId;
      if (coverId) {
        const [activeCover] = await db
          .select({ id: media.id })
          .from(media)
          .where(and(eq(media.id, coverId), isNull(media.deletedAt)))
          .limit(1);
        if (!activeCover) coverId = null;
      }
      if (!coverId) {
        const [firstMedia] = await db
          .select({ id: media.id })
          .from(media)
          .where(whereClause)
          .orderBy(desc(media.createdAt))
          .limit(1);
        coverId = firstMedia?.id ?? null;
      }

      return {
        id: album.id,
        name: album.name,
        description: album.description,
        coverMediaId: coverId,
        coverUrl: coverId ? `/api/media/${coverId}/thumbnail` : null,
        itemCount: stat?.count ?? 0,
        createdAt: album.createdAt.toISOString(),
        updatedAt: album.updatedAt.toISOString(),
      };
    })
  );

  return results;
}

export async function listSpecialDates() {
  const db = getDb();
  const rows = await db
    .select({
      id: specialDates.id,
      title: specialDates.title,
      date: specialDates.date,
      note: specialDates.note,
      createdAt: specialDates.createdAt,
      createdByName: users.displayName,
    })
    .from(specialDates)
    .leftJoin(users, eq(specialDates.createdBy, users.id))
    .orderBy(desc(specialDates.date));

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    date: r.date,
    note: r.note,
    createdByName: r.createdByName ?? "Owner",
    createdAt: r.createdAt.toISOString(),
  }));
}
