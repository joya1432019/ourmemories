import { getDb } from "@/db";
import { activityLogs } from "@/db/schema";
import { logger } from "./logger";

export async function logActivity(params: {
  userId: string;
  action:
    | "upload"
    | "delete"
    | "restore"
    | "album_create"
    | "album_update"
    | "album_delete"
    | "album_media_add"
    | "album_media_remove"
    | "favorite"
    | "password_change"
    | "drive_connect"
    | "drive_disconnect"
    | "special_date_add"
    | "special_date_delete";
  targetType: "media" | "album" | "user" | "storage" | "timeline";
  targetId?: string | null;
  summary: string;
}) {
  try {
    const db = getDb();
    await db.insert(activityLogs).values({
      userId: params.userId,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId ?? null,
      summary: params.summary.slice(0, 240),
    });
  } catch (err) {
    logger.warn("activity.log_failed", { error: err, action: params.action });
  }
}
