import { requirePageSession } from "@/lib/auth";
import { listAlbumsWithStats, listMediaItems } from "@/lib/media-queries";
import { MediaLibraryClient } from "@/components/MediaLibraryClient";

export const dynamic = "force-dynamic";

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const session = await requirePageSession();
  const params = await searchParams;
  const initialSearch = params.search?.trim() ?? "";

  const [media, albums] = await Promise.all([
    listMediaItems({
      userId: session.userId,
      type: "photo",
      search: initialSearch || undefined,
      page: 1,
      limit: 24,
    }),
    listAlbumsWithStats(),
  ]);

  return (
    <MediaLibraryClient
      mediaType="photo"
      title="Photo Gallery"
      subtitle="Full-resolution private photography"
      initialItems={media.items}
      initialTotal={media.total}
      initialHasMore={media.hasMore}
      albums={albums}
      initialSearch={initialSearch}
    />
  );
}
