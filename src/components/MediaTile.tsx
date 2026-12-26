"use client";

import { memo, useRef } from "react";
import { Check, Download, FolderPlus, Heart, MoreHorizontal, Play, Trash2 } from "lucide-react";
import type { MediaItem } from "@/types/api";
import { cn, displayName, formatDuration } from "@/lib/format";
import { MediaImage } from "./MediaImage";
import { Menu, type MenuItem } from "./Menu";

export interface TileActions {
  onOpen: (item: MediaItem, tile: Element) => void;
  onToggleSelect: (id: string, range: boolean) => void;
  onFavorite: (item: MediaItem) => void;
  onDownload: (item: MediaItem) => void;
  onAddToAlbum: (item: MediaItem) => void;
  onTrash: (item: MediaItem) => void;
  extraItems?: (item: MediaItem) => MenuItem[];
}

const LONG_PRESS_MS = 420;

export const MediaTile = memo(function MediaTile({
  item,
  selecting,
  selected,
  bare = false,
  actions,
}: {
  item: MediaItem;
  selecting: boolean;
  selected: boolean;
  /** Compact grid: image only, no hover controls. */
  bare?: boolean;
  actions: TileActions;
}) {
  const root = useRef<HTMLDivElement>(null);
  const press = useRef<{ timer?: ReturnType<typeof setTimeout>; fired: boolean }>({
    fired: false,
  });
  const name = displayName(item.fileName);
  const endPress = () => clearTimeout(press.current.timer);

  return (
    <div
      ref={root}
      data-media-id={item.id}
      className="tile group"
      onContextMenu={(e) => press.current.fired && e.preventDefault()}
    >
      <MediaImage
        src={item.thumbnailUrl}
        alt=""
        className={cn(selected && "!scale-100 opacity-60")}
      />

      <button
        type="button"
        aria-label={selecting ? `Select ${name}` : `Open ${name}`}
        aria-pressed={selecting ? selected : undefined}
        className="absolute inset-0 focus-visible:outline-offset-[-3px]"
        // Long press starts selecting on touch, where there is no hover control to do it.
        onPointerDown={(e) => {
          press.current.fired = false;
          if (e.pointerType === "mouse" || selecting) return;
          press.current.timer = setTimeout(() => {
            press.current.fired = true;
            navigator.vibrate?.(8);
            actions.onToggleSelect(item.id, false);
          }, LONG_PRESS_MS);
        }}
        onPointerUp={endPress}
        onPointerCancel={endPress}
        onPointerLeave={endPress}
        onClick={(e) => {
          if (press.current.fired) {
            press.current.fired = false;
            return;
          }
          if (selecting) actions.onToggleSelect(item.id, e.shiftKey);
          else if (root.current) actions.onOpen(item, root.current);
        }}
      />

      {selected && (
        <span className="pointer-events-none absolute inset-0 rounded-[3px] ring-3 ring-inset ring-champagne" />
      )}

      {item.mediaType === "video" && (
        <span className="on-dark pointer-events-none absolute bottom-2 left-2 flex items-center gap-1 rounded bg-black/55 px-1.5 py-0.5 text-xs tabular-nums text-ink">
          <Play className="size-3 fill-current" />
          {item.durationSeconds ? formatDuration(item.durationSeconds) : "Video"}
        </span>
      )}

      {item.isFavorite && !bare && (
        <Heart className="on-dark pointer-events-none absolute bottom-2.5 right-2.5 size-4 fill-ink text-ink drop-shadow-md transition-opacity group-hover:opacity-0" />
      )}

      {(selecting || !bare) && (
        <button
          type="button"
          tabIndex={selecting ? -1 : 0}
          aria-label={selected ? `Deselect ${name}` : `Select ${name}`}
          onClick={(e) => actions.onToggleSelect(item.id, e.shiftKey)}
          className={cn(
            "on-dark absolute left-0 top-0 grid size-10 place-items-center transition-opacity",
            !selecting && "opacity-0 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:hidden"
          )}
        >
          <span
            className={cn(
              "grid size-6 place-items-center rounded-full border-[1.5px] transition-colors",
              selected ? "border-champagne bg-champagne text-canvas" : "border-white/85 bg-black/30"
            )}
          >
            {selected && <Check className="size-4" strokeWidth={2.5} />}
          </span>
        </button>
      )}

      {!selecting && !bare && (
        <div className="on-dark pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-end bg-linear-to-t from-black/60 to-transparent pl-3 pr-1 pt-10 opacity-0 transition-opacity duration-200 focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:hidden">
          <button
            type="button"
            aria-label={item.isFavorite ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
            aria-pressed={item.isFavorite}
            className="icon-btn pointer-events-auto text-ink"
            onClick={() => actions.onFavorite(item)}
          >
            <Heart className={cn("size-[1.15rem]", item.isFavorite && "fill-current")} />
          </button>
          <Menu
            label={`More options for ${name}`}
            icon={MoreHorizontal}
            className="pointer-events-auto text-ink"
            items={[
              { label: "Add to album", icon: FolderPlus, onSelect: () => actions.onAddToAlbum(item) },
              { label: "Download original", icon: Download, onSelect: () => actions.onDownload(item) },
              ...(actions.extraItems?.(item) ?? []),
              { label: "Move to Trash", icon: Trash2, danger: true, onSelect: () => actions.onTrash(item) },
            ]}
          />
        </div>
      )}
    </div>
  );
});
