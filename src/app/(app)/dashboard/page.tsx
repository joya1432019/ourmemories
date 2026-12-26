import { requirePageSession } from "@/lib/auth";
import { getDriveConnectionStatus } from "@/lib/drive";
import { canManageDriveStorage } from "@/lib/env";
import { getDashboardSummary, listAlbumsWithStats } from "@/lib/media-queries";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await requirePageSession();
  const [summary, drive, albums] = await Promise.all([
    getDashboardSummary(session.userId),
    getDriveConnectionStatus(canManageDriveStorage(session.username)),
    listAlbumsWithStats(),
  ]);

  return (
    <DashboardClient
      userName={session.displayName}
      initialStats={{ ...summary, drive }}
      albums={albums}
    />
  );
}
