import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { albums } from "@/db/schema";
import { requirePageSession } from "@/lib/auth";
import { getMediaItem, listMediaItems } from "@/lib/media-queries";
import { getPrefs } from "@/lib/prefs-server";
import { isUuid } from "@/lib/validation";
import { AlbumDetailClient } from "@/components/AlbumDetailClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Album" };

export default async function AlbumDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [session, { id }, { layout }] = await Promise.all([requirePageSession(), params, getPrefs()]);
  if (!isUuid(id)) notFound();

  const [[album], initial] = await Promise.all([
    getDb().select().from(albums).where(eq(albums.id, id)).limit(1),
    listMediaItems({ userId: session.userId, albumId: id }),
  ]);
  if (!album) notFound();
  // A cover that has since been moved to Trash falls back to the newest photo.
  const cover = album.coverMediaId && (await getMediaItem(session.userId, album.coverMediaId));

  return (
    <AlbumDetailClient
      key={album.id}
      initialAlbum={{
        id: album.id,
        name: album.name,
        description: album.description,
        coverMediaId: cover ? cover.id : null,
        createdAt: album.createdAt.toISOString(),
      }}
      initial={initial}
      layout={layout}
    />
  );
}
