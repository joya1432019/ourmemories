"use client";

import type { MediaItem } from "@/types/api";
import { cn } from "@/lib/format";
import { useLiveItems } from "@/lib/media-bus";
import { useMediaSurface } from "./MediaGrid";
import { VIDEO_GRID, VideoCard } from "./VideoCard";

/** A short run of memories on the home page, with its own viewer. */
export function MediaShelf({ items: initial, variant }: { items: MediaItem[]; variant: "photos" | "videos" }) {
  const items = useLiveItems(initial);
  const surface = useMediaSurface({ items });
  // One large print beside four small ones needs exactly five.
  const lead = items.length >= 5;

  return (
    <>
      {variant === "videos" ? (
        <div className={VIDEO_GRID}>
          {items.slice(0, 3).map((item) => (
            <VideoCard key={item.id} item={item} tile={surface.tile(item)} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5 md:grid-cols-4 md:gap-2.5">
          {items.slice(0, lead ? 5 : 4).map((item, i) => (
            <div key={item.id} className={cn("aspect-square", lead && i === 0 && "col-span-2 row-span-2")}>
              {surface.tile(item)}
            </div>
          ))}
        </div>
      )}
      {surface.overlays}
    </>
  );
}
