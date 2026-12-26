import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { albums } from "@/db/schema";
import { requirePageSession } from "@/lib/auth";
import { listMediaItems } from "@/lib/media-queries";
import { isUuid } from "@/lib/validation";
import { AlbumDetailClient } from "@/components/AlbumDetailClient";

export const dynamic = "force-dynamic";

export default async function AlbumDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requirePageSession();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const db = getDb();
  const [album] = await db
    .select()
    .from(albums)
    .where(eq(albums.id, id))
    .limit(1);

  if (!album) notFound();

  const mediaList = await listMediaItems({
    userId: session.userId,
    albumId: id,
    limit: 60,
    page: 1,
  });

  return (
    <AlbumDetailClient
      initialAlbum={{
        id: album.id,
        name: album.name,
        description: album.description,
        coverMediaId: album.coverMediaId,
        coverUrl: album.coverMediaId
          ? `/api/media/${album.coverMediaId}/thumbnail`
          : mediaList.items[0]?.thumbnailUrl ?? null,
      }}
      initialItems={mediaList.items}
    />
  );
}
