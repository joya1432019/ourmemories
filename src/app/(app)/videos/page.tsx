import { requirePageSession } from "@/lib/auth";
import { listAlbumsWithStats, listMediaItems } from "@/lib/media-queries";
import { MediaLibraryClient } from "@/components/MediaLibraryClient";

export const dynamic = "force-dynamic";

export default async function VideosPage({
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
      type: "video",
      search: initialSearch || undefined,
      page: 1,
      limit: 24,
    }),
    listAlbumsWithStats(),
  ]);

  return (
    <MediaLibraryClient
      mediaType="video"
      title="Video Library"
      subtitle="Private Range-streamed HD films"
      initialItems={media.items}
      initialTotal={media.total}
      initialHasMore={media.hasMore}
      albums={albums}
      initialSearch={initialSearch}
    />
  );
}
