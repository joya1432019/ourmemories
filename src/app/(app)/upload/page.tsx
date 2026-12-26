import { requirePageSession } from "@/lib/auth";
import { getDriveConnectionStatus } from "@/lib/drive";
import { canManageDriveStorage } from "@/lib/env";
import { listAlbumsWithStats } from "@/lib/media-queries";
import { UploadManagerClient } from "@/components/UploadManagerClient";

export const dynamic = "force-dynamic";

export default async function UploadPage() {
  const session = await requirePageSession();
  const [albums, drive] = await Promise.all([
    listAlbumsWithStats(),
    getDriveConnectionStatus(canManageDriveStorage(session.username)),
  ]);

  return (
    <UploadManagerClient
      albums={albums}
      driveConnected={drive.connected}
      canManageStorage={drive.canManageStorage}
      ownerEmail={drive.ownerEmail}
    />
  );
}
