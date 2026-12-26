import { requirePageSession } from "@/lib/auth";
import { listAlbumsWithStats, listMediaItems } from "@/lib/media-queries";
import { MediaLibraryClient } from "@/components/MediaLibraryClient";

export const dynamic = "force-dynamic";

export default async function GalleryPage() {
  const session = await requirePageSession();
  const [media, albums] = await Promise.all([
    listMediaItems({ userId: session.userId, type: "photo", page: 1, limit: 24 }),
    listAlbumsWithStats(),
  ]);

  return (
    <MediaLibraryClient
      mediaType="photo"
      title="Photo Gallery"
      subtitle="Full-resolution private photography stored in Google Drive"
      initialItems={media.items}
      initialTotal={media.total}
      initialHasMore={media.hasMore}
      albums={albums}
    />
  );
}
