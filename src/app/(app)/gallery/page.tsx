import { renderLibrary } from "@/lib/library-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Photos" };

export default async function GalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string | string[] }>;
}) {
  const { search } = await searchParams;
  return renderLibrary("photo", typeof search === "string" ? search.trim() : "");
}
