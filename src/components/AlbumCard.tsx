import Link from "next/link";
import type { AlbumSummary } from "@/types/api";
import { plural } from "@/lib/format";

/** The cover on top of two more prints from the album, which fan out on hover. */
export function AlbumCard({ album }: { album: AlbumSummary }) {
  const [second, third] = album.previewUrls;
  const print = "absolute inset-0 overflow-hidden rounded-[3px] bg-surface shadow-lg transition-transform duration-500 ease-out-soft";
  return (
    <Link href={`/albums/${album.id}`} className="group block">
      <div className="relative mx-3 mt-3 aspect-[4/5]">
        {third && (
          <div className={`${print} rotate-[4deg] group-hover:translate-x-2 group-hover:rotate-[8deg]`}>
            <img src={third} alt="" loading="lazy" className="size-full object-cover brightness-75" />
          </div>
        )}
        {second && (
          <div className={`${print} -rotate-[2.5deg] group-hover:-translate-x-2 group-hover:-rotate-[6deg]`}>
            <img src={second} alt="" loading="lazy" className="size-full object-cover brightness-75" />
          </div>
        )}
        <div className={`${print} group-hover:-translate-y-1`}>
          {album.coverUrl ? (
            <img src={album.coverUrl} alt="" loading="lazy" className="size-full object-cover" />
          ) : (
            <span className="grid size-full place-items-center p-6 text-center text-ink-3">
              Waiting for its first photo
            </span>
          )}
        </div>
      </div>
      <h3 className="mx-3 mt-6 line-clamp-2 font-serif text-xl leading-snug tracking-tight">{album.name}</h3>
      <p className="mx-3 mt-0.5 text-sm text-ink-3">{plural(album.itemCount, "memory", "memories")}</p>
    </Link>
  );
}
