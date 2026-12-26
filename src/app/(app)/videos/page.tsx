import { requirePageSession } from "@/lib/auth";
import { listAlbumsWithStats, listMediaItems } from "@/lib/media-queries";
import { MediaLibraryClient } from "@/components/MediaLibraryClient";

export const dynamic = "force-dynamic";

export default async function VideosPage() {
  const session = await requirePageSession();
  const [media, albums] = await Promise.all([
    listMediaItems({ userId: session.userId, type: "video", page: 1, limit: 24 }),
    listAlbumsWithStats(),
  ]);

  return (
    <MediaLibraryClient
      mediaType="video"
      title="Video Library"
      subtitle="Authenticated Range-streamed films stored privately in Google Drive"
      initialItems={media.items}
      initialTotal={media.total}
      initialHasMore={media.hasMore}
      albums={albums}
    />
  );
}
