import { requirePageSession } from "@/lib/auth";
import { listTrashedMedia } from "@/lib/media-queries";
import { TrashClient } from "@/components/TrashClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trash" };

export default async function TrashPage() {
  await requirePageSession();
  return <TrashClient initialItems={await listTrashedMedia()} />;
}
