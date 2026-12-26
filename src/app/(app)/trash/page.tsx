import { requirePageSession } from "@/lib/auth";
import { listTrashedMedia } from "@/lib/media-queries";
import { TrashClient } from "@/components/TrashClient";

export const dynamic = "force-dynamic";

export default async function TrashPage() {
  await requirePageSession();
  const items = await listTrashedMedia();
  return <TrashClient initialItems={items} />;
}
