import { requirePageSession } from "@/lib/auth";
import { listAlbumsWithStats } from "@/lib/media-queries";
import { AlbumsClient } from "@/components/AlbumsClient";

export const dynamic = "force-dynamic";

export default async function AlbumsPage() {
  await requirePageSession();
  const albums = await listAlbumsWithStats();
  return <AlbumsClient initialAlbums={albums} />;
}
