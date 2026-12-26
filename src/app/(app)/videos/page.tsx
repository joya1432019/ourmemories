import { renderLibrary } from "@/lib/library-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Videos" };

export default async function VideosPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string | string[] }>;
}) {
  const { search } = await searchParams;
  return renderLibrary("video", typeof search === "string" ? search.trim() : "");
}
