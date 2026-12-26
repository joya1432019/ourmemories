import { requirePageSession } from "@/lib/auth";
import { listAlbumsWithStats } from "@/lib/media-queries";
import { AlbumsClient } from "@/components/AlbumsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Albums" };

export default async function AlbumsPage() {
  await requirePageSession();
  return <AlbumsClient albums={await listAlbumsWithStats()} />;
}
