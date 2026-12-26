"use client";

import type { MediaItem } from "@/types/api";
import { displayName } from "@/lib/format";
import { useDates } from "./TimeZone";

export const VIDEO_GRID = "grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3";

/** A wide tile with its name and date underneath. */
export function VideoCard({ item, tile }: { item: MediaItem; tile: React.ReactNode }) {
  const dates = useDates();
  return (
    <div className="min-w-0">
      <div className="aspect-video">{tile}</div>
      <p className="mt-3 truncate">{displayName(item.fileName)}</p>
      <p className="text-sm text-ink-3">{dates.date(item.capturedAt ?? item.createdAt)}</p>
    </div>
  );
}
