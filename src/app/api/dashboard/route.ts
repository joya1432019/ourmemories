import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { getDriveConnectionStatus } from "@/lib/drive";
import { canManageDriveStorage } from "@/lib/env";
import { logger } from "@/lib/logger";
import { getDashboardSummary } from "@/lib/media-queries";
import { getPrefs } from "@/lib/prefs-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { session, error } = await requireApiSession(req);
  if (error) return error;

  try {
    const [summary, driveStatus] = await Promise.all([
      getPrefs().then(({ timeZone }) => getDashboardSummary(session.userId, timeZone)),
      getDriveConnectionStatus(canManageDriveStorage(session.username)),
    ]);
    return NextResponse.json({ ...summary, drive: driveStatus });
  } catch (err) {
    logger.error("dashboard.load_error", { error: err });
    return NextResponse.json(
      { error: "Unable to load dashboard summary." },
      { status: 500 }
    );
  }
}
