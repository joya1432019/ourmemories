import { MediaLibraryClient, type LibraryKind } from "@/components/MediaLibraryClient";
import { requirePageSession } from "./auth";
import { listAlbumsWithStats, listMediaItems, listMediaMonths } from "./media-queries";
import { getPrefs } from "./prefs-server";

/** Photos, Videos and Favorites are one page with a different starting filter. */
export async function renderLibrary(kind: LibraryKind, search = "") {
  const [session, prefs] = await Promise.all([requirePageSession(), getPrefs()]);
  const type = kind === "favorites" ? undefined : kind;
  const [initial, months, albums] = await Promise.all([
    listMediaItems({
      userId: session.userId,
      type,
      favoritesOnly: kind === "favorites",
      search,
      sort: prefs.sort,
      timeZone: prefs.timeZone,
    }),
    listMediaMonths({ timeZone: prefs.timeZone, type }),
    listAlbumsWithStats(),
  ]);
  return (
    <MediaLibraryClient
      key={kind + search}
      kind={kind}
      initial={initial}
      months={months}
      albums={albums}
      initialLayout={prefs.layout}
      initialSort={prefs.sort}
      initialSearch={search}
    />
  );
}
