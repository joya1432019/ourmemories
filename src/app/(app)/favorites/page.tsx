import { renderLibrary } from "@/lib/library-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Favorites" };

export default async function FavoritesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string | string[] }>;
}) {
  const { search } = await searchParams;
  return renderLibrary("favorites", typeof search === "string" ? search.trim() : "");
}
