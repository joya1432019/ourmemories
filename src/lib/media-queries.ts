import { and, asc, desc, eq, ilike, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { activityLogs, albums, media, specialDates, users } from "@/db/schema";
import type { AlbumSummary, MediaItem, MediaMonth, MediaPage } from "@/types/api";
import type { Sort } from "./prefs";

export interface MediaListQuery {
  userId: string;
  type?: "photo" | "video" | "all";
  search?: string;
  sort?: Sort;
  favoritesOnly?: boolean;
  albumId?: string;
  excludeAlbumId?: string;
  /** Inclusive calendar days (YYYY-MM-DD) in `timeZone`. */
  from?: string;
  to?: string;
  timeZone?: string;
  offset?: number;
  limit?: number;
}

const takenAt = sql`COALESCE(${media.capturedAt}, ${media.createdAt})`;

const ORDER: Record<Sort, SQL> = {
  captured_desc: sql`${takenAt} DESC`,
  captured_asc: sql`${takenAt} ASC`,
  newest: desc(media.createdAt),
  name_asc: asc(media.fileName),
  size_desc: desc(media.fileSize),
};

function inAlbum(albumId: string): SQL {
  return sql`(${media.albumId} = ${albumId} OR EXISTS (
    SELECT 1 FROM album_media am WHERE am.media_id = ${media.id} AND am.album_id = ${albumId}
  ))`;
}

function isFavoriteOf(userId: string): SQL<boolean> {
  return sql<boolean>`EXISTS (
    SELECT 1 FROM favorites f WHERE f.media_id = ${media.id} AND f.user_id = ${userId}
  )`;
}

async function selectMedia(
  userId: string,
  where: SQL | undefined,
  order: SQL,
  limit: number,
  offset = 0
): Promise<MediaItem[]> {
  const rows = await getDb()
    .select({
      id: media.id,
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
      isFavorite: isFavoriteOf(userId),
    })
    .from(media)
    .innerJoin(users, eq(media.uploadedBy, users.id))
    .leftJoin(albums, eq(media.albumId, albums.id))
    .where(where)
    // The id tiebreaker keeps paging stable when a batch shares one timestamp.
    .orderBy(order, desc(media.id))
    .limit(limit)
    .offset(offset);

  return rows.map(({ uploaderId, uploaderUsername, uploaderDisplayName, ...row }) => ({
    ...row,
    mediaType: row.mediaType === "video" ? "video" : "photo",
    capturedAt: row.capturedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    uploadedBy: {
      id: uploaderId,
      username: uploaderUsername,
      displayName: uploaderDisplayName,
    },
    thumbnailUrl: `/api/media/${row.id}/thumbnail`,
    streamUrl: `/api/media/${row.id}/stream`,
    downloadUrl: `/api/media/${row.id}/download`,
  }));
}

export async function listMediaItems(query: MediaListQuery): Promise<MediaPage> {
  const limit = Math.min(60, Math.max(1, Math.floor(query.limit ?? 40)));
  const offset = Math.max(0, Math.floor(query.offset ?? 0));
  const sort = query.sort ?? "captured_desc";
  const conditions: SQL[] = [isNull(media.deletedAt)];

  if (query.type === "photo" || query.type === "video") {
    conditions.push(eq(media.mediaType, query.type));
  }
  if (query.search?.trim()) {
    const pattern = `%${query.search.trim().replace(/[%_\\]/g, "\\$&")}%`;
    conditions.push(ilike(media.fileName, pattern));
  }
  if (query.albumId) conditions.push(inAlbum(query.albumId));
  if (query.excludeAlbumId) conditions.push(sql`${inAlbum(query.excludeAlbumId)} IS NOT TRUE`);
  if (query.favoritesOnly) conditions.push(isFavoriteOf(query.userId));

  // Filter on the same date the list is ordered by.
  const day = sql`(${sort === "newest" ? media.createdAt : takenAt} AT TIME ZONE ${query.timeZone ?? "UTC"})::date`;
  if (query.from) conditions.push(sql`${day} >= ${query.from}::date`);
  if (query.to) conditions.push(sql`${day} <= ${query.to}::date`);

  const where = and(...conditions);
  const [countRows, items] = await Promise.all([
    getDb().select({ count: sql<number>`count(*)::int` }).from(media).where(where),
    selectMedia(query.userId, where, ORDER[sort], limit, offset),
  ]);
  const total = countRows[0]?.count ?? 0;
  return { items, total, hasMore: offset + items.length < total };
}

/** One active item plus every album it belongs to. */
export async function getMediaItem(userId: string, id: string) {
  const [items, albumLinks] = await Promise.all([
    selectMedia(userId, and(eq(media.id, id), isNull(media.deletedAt)), ORDER.newest, 1),
    getDb()
      .select({ id: albums.id, name: albums.name })
      .from(albums)
      .where(
        sql`EXISTS (SELECT 1 FROM album_media am WHERE am.album_id = albums.id AND am.media_id = ${id})
          OR EXISTS (SELECT 1 FROM media m WHERE m.album_id = albums.id AND m.id = ${id})`
      )
      .orderBy(asc(albums.name)),
  ]);
  return items[0] ? { ...items[0], albums: albumLinks } : null;
}

/** Months that hold memories, newest first, for date navigation. */
export async function listMediaMonths(params: {
  timeZone: string;
  type?: "photo" | "video";
  by?: "captured" | "added";
}): Promise<MediaMonth[]> {
  const date = params.by === "added" ? sql`${media.createdAt}` : takenAt;
  const rows = await getDb()
    .select({
      month: sql<string>`to_char(${date} AT TIME ZONE ${params.timeZone}, 'YYYY-MM')`,
      count: sql<number>`count(*)::int`,
      coverId: sql<string>`(array_agg(${media.id} ORDER BY ${date} DESC))[1]`,
    })
    .from(media)
    .where(
      and(
        isNull(media.deletedAt),
        params.type ? eq(media.mediaType, params.type) : undefined
      )
    )
    .groupBy(sql`1`)
    .orderBy(sql`1 DESC`);
  return rows.map(({ coverId, ...row }) => ({
    ...row,
    coverUrl: `/api/media/${coverId}/thumbnail`,
  }));
}

export async function getDashboardSummary(userId: string, timeZone: string) {
  const db = getDb();
  const active = isNull(media.deletedAt);
  const localDay = sql`(${takenAt} AT TIME ZONE ${timeZone})`;
  const today = sql`(now() AT TIME ZONE ${timeZone})`;

  const [counts, albumCount, uploaders, milestones, photos, videos, favorites, onThisDay, months, activity] =
    await Promise.all([
      db
        .select({
          totalPhotos: sql<number>`count(*) filter (where ${media.mediaType} = 'photo')::int`,
          totalVideos: sql<number>`count(*) filter (where ${media.mediaType} = 'video')::int`,
          totalBytes: sql<string>`coalesce(sum(${media.fileSize}), 0)::text`,
        })
        .from(media)
        .where(active),
      db.select({ count: sql<number>`count(*)::int` }).from(albums),
      db
        .select({
          userId: users.id,
          displayName: users.displayName,
          count: sql<number>`count(${media.id})::int`,
        })
        .from(users)
        .leftJoin(media, and(eq(media.uploadedBy, users.id), active))
        .groupBy(users.id)
        .orderBy(asc(users.createdAt)),
      db
        .select({ title: specialDates.title, date: specialDates.date })
        .from(specialDates)
        .orderBy(asc(specialDates.date))
        .limit(1),
      selectMedia(userId, and(active, eq(media.mediaType, "photo")), ORDER.newest, 12),
      selectMedia(userId, and(active, eq(media.mediaType, "video")), ORDER.newest, 4),
      selectMedia(userId, and(active, isFavoriteOf(userId)), ORDER.newest, 12),
      selectMedia(
        userId,
        and(
          active,
          sql`to_char(${localDay}, 'MM-DD') = to_char(${today}, 'MM-DD')`,
          sql`${localDay} < date_trunc('year', ${today})`
        ),
        ORDER.captured_desc,
        8
      ),
      listMediaMonths({ timeZone }),
      db
        .select({
          id: activityLogs.id,
          action: activityLogs.action,
          summary: activityLogs.summary,
          createdAt: activityLogs.createdAt,
        })
        .from(activityLogs)
        .orderBy(desc(activityLogs.createdAt))
        .limit(6),
    ]);

  return {
    totalPhotos: counts[0]?.totalPhotos ?? 0,
    totalVideos: counts[0]?.totalVideos ?? 0,
    totalBytes: Number(counts[0]?.totalBytes ?? "0"),
    totalAlbums: albumCount[0]?.count ?? 0,
    uploaders,
    primaryMilestone: milestones[0] ?? null,
    recentPhotos: photos,
    recentVideos: videos,
    featured: favorites.length > 0 ? favorites : photos.slice(0, 6),
    onThisDay,
    months: months.slice(0, 12),
    recentActivity: activity.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
  };
}

export type DashboardSummary = Awaited<ReturnType<typeof getDashboardSummary>>;

export async function listTrashedMedia() {
  const rows = await getDb()
    .select({
      id: media.id,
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
    .orderBy(desc(media.deletedAt));

  const now = Date.now();
  return rows.map((r) => {
    const deletedAt = r.deletedAt ?? new Date();
    const elapsedDays = Math.floor((now - deletedAt.getTime()) / 86_400_000);
    return {
      ...r,
      mediaType: (r.mediaType === "video" ? "video" : "photo") as "photo" | "video",
      deletedAt: deletedAt.toISOString(),
      createdAt: r.createdAt.toISOString(),
      daysRemaining: Math.max(0, 30 - elapsedDays),
      thumbnailUrl: `/api/media/${r.id}/thumbnail?includeTrashed=1`,
    };
  });
}

export async function listAlbumsWithStats(): Promise<AlbumSummary[]> {
  // Written as "albums.id": drizzle drops the table name in single-table selects,
  // which would make the correlated subqueries ambiguous.
  const members = sql`FROM media m WHERE m.deleted_at IS NULL AND (
    m.album_id = albums.id
    OR EXISTS (SELECT 1 FROM album_media am WHERE am.album_id = albums.id AND am.media_id = m.id)
  )`;
  const rows = await getDb()
    .select({
      id: albums.id,
      name: albums.name,
      description: albums.description,
      createdAt: albums.createdAt,
      updatedAt: albums.updatedAt,
      itemCount: sql<number>`(SELECT count(*)::int ${members})`,
      previewIds: sql<string[]>`ARRAY(
        SELECT m.id ${members}
        ORDER BY (m.id = albums.cover_media_id) DESC NULLS LAST, m.created_at DESC LIMIT 3
      )`,
    })
    .from(albums)
    .orderBy(desc(albums.updatedAt));

  return rows.map(({ previewIds, ...row }) => {
    const [cover, ...rest] = previewIds.map((id) => `/api/media/${id}/thumbnail`);
    return {
      ...row,
      coverMediaId: previewIds[0] ?? null,
      coverUrl: cover ?? null,
      previewUrls: rest,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

export async function listSpecialDates() {
  const rows = await getDb()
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
    ...r,
    createdByName: r.createdByName ?? "Owner",
    createdAt: r.createdAt.toISOString(),
  }));
}
