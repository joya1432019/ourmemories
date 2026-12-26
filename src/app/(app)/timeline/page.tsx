import { requirePageSession } from "@/lib/auth";
import {
  listAlbumsWithStats,
  listMediaItems,
  listSpecialDates,
} from "@/lib/media-queries";
import { TimelineClient } from "@/components/TimelineClient";

export const dynamic = "force-dynamic";

export default async function TimelinePage() {
  const session = await requirePageSession();
  const [media, specialDates, albums] = await Promise.all([
    listMediaItems({ userId: session.userId, type: "all", limit: 60, page: 1 }),
    listSpecialDates(),
    listAlbumsWithStats(),
  ]);

  return (
    <TimelineClient
      initialMedia={media.items}
      initialSpecialDates={specialDates}
      albums={albums}
    />
  );
}
