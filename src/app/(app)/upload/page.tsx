import { requirePageSession } from "@/lib/auth";
import { getDriveConnectionStatus } from "@/lib/drive";
import { canManageDriveStorage } from "@/lib/env";
import { listAlbumsWithStats } from "@/lib/media-queries";
import { UploadManagerClient } from "@/components/UploadManagerClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add memories" };

export default async function UploadPage({
  searchParams,
}: {
  searchParams: Promise<{ album?: string | string[] }>;
}) {
  const session = await requirePageSession();
  const [albums, { album }] = await Promise.all([listAlbumsWithStats(), searchParams]);
  return (
    <UploadManagerClient
      albums={albums}
      drive={getDriveConnectionStatus(canManageDriveStorage(session.username))}
      initialAlbumId={albums.find((a) => a.id === album)?.id ?? null}
    />
  );
}
