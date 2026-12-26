"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Download, FolderMinus, FolderPlus, Trash2, X } from "lucide-react";
import type { MediaItem } from "@/types/api";
import { cn, displayName, plural } from "@/lib/format";
import { publishMedia } from "@/lib/media-bus";
import type { Layout } from "@/lib/prefs";
import { useMediaActions } from "@/lib/use-media-actions";
import { useSelection } from "@/lib/use-selection";
import { morph, returnToTile } from "@/lib/view-transition";
import { AlbumPicker } from "./AlbumPicker";
import { ConfirmDialog } from "./Dialog";
import { MediaLightbox } from "./MediaLightbox";
import { MediaTile, type TileActions } from "./MediaTile";
import type { MenuItem } from "./Menu";

export interface MediaSection {
  key: string;
  heading?: React.ReactNode;
  items: MediaItem[];
}

/** Row span of a tile in 1/40ths of a column, plus two rows for the gap below it. */
function masonrySpan({ width, height }: MediaItem): number {
  const ratio = width && height ? height / width : 1.25;
  return Math.round(Math.min(2, Math.max(0.45, ratio)) * 40) + 2;
}

/**
 * The shared media surface: tiles, selection with bulk actions, and the full-screen viewer.
 * Pages supply the items, already split into sections, and may swap in their own tile layout.
 */
export function useMediaSurface({
  items,
  onNearEnd,
  albumId,
  extraItems,
}: {
  items: MediaItem[];
  onNearEnd?: () => void;
  /** Set on an album page: adds "remove from this album". */
  albumId?: string;
  extraItems?: (item: MediaItem) => MenuItem[];
}) {
  const actions = useMediaActions();
  const selection = useSelection(useMemo(() => items.map((m) => m.id), [items]));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [albumFor, setAlbumFor] = useState<string[] | null>(null);
  const [trashFor, setTrashFor] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const open = (item: MediaItem, tile?: Element | null) =>
    morph(() => setActiveId(item.id), tile, () => document.querySelector("[data-viewer-media]"));

  const close = () =>
    morph(
      () => setActiveId(null),
      document.querySelector("[data-viewer-media]"),
      () => returnToTile(activeId)
    );

  const askToTrash = (ids: string[]) => {
    setTrashFor(ids);
    setConfirming(true);
  };

  const confirmTrash = async () => {
    setBusy(true);
    const removed = await actions.moveToTrash(trashFor);
    setBusy(false);
    setConfirming(false);
    publishMedia({ kind: "remove", ids: removed });
    if (removed.length === trashFor.length) selection.stop();
  };

  const tileActions: TileActions = {
    onOpen: open,
    onToggleSelect: selection.toggle,
    onFavorite: actions.toggleFavorite,
    onDownload: (item) => void actions.download([item]),
    onAddToAlbum: (item) => setAlbumFor([item.id]),
    onTrash: (item) => askToTrash([item.id]),
    extraItems,
  };

  const single = trashFor.length === 1 ? items.find((m) => m.id === trashFor[0]) : null;

  const tile = (item: MediaItem, bare = false) => (
    <MediaTile
      key={item.id}
      item={item}
      bare={bare}
      selecting={selection.selecting}
      selected={selection.has(item.id)}
      actions={tileActions}
    />
  );

  const overlays = (
    <>
      <AnimatePresence>
        {selection.selecting && (
          <motion.div
            role="toolbar"
            aria-label="Selected memories"
            initial={{ y: 90, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 90, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-0 bottom-0 z-50 flex items-center gap-1 bg-raised px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-12px_40px_rgb(0_0_0/0.3)] sm:inset-x-auto sm:bottom-6 sm:left-1/2 sm:-translate-x-1/2 sm:rounded-xl sm:py-2 lg:left-[calc(50%+7.5rem)]"
          >
            <button
              type="button"
              className="icon-btn"
              aria-label="Stop selecting"
              onClick={selection.stop}
            >
              <X className="size-5" />
            </button>
            <span className="mr-auto min-w-24 text-sm tabular-nums sm:mr-4" aria-live="polite">
              {selection.ids.length === 0 ? "Choose memories" : `${selection.ids.length} selected`}
            </span>
            {selection.ids.length < items.length && (
              <button type="button" className="btn btn-quiet" onClick={selection.selectAll}>
                All
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              aria-label="Add selected to an album"
              disabled={!selection.ids.length}
              onClick={() => setAlbumFor(selection.ids)}
            >
              <FolderPlus className="size-5" />
            </button>
            {albumId && (
              <button
                type="button"
                className="icon-btn"
                aria-label="Remove selected from this album"
                disabled={!selection.ids.length}
                onClick={() => {
                  void actions.removeFromAlbum(albumId, selection.ids);
                  selection.stop();
                }}
              >
                <FolderMinus className="size-5" />
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              aria-label="Download selected"
              disabled={!selection.ids.length}
              onClick={() => void actions.download(items.filter((m) => selection.has(m.id)))}
            >
              <Download className="size-5" />
            </button>
            <button
              type="button"
              className="icon-btn text-wine-ink"
              aria-label="Move selected to Trash"
              disabled={!selection.ids.length}
              onClick={() => askToTrash(selection.ids)}
            >
              <Trash2 className="size-5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <MediaLightbox
        items={items}
        activeId={activeId}
        onChange={setActiveId}
        onClose={close}
        onNearEnd={onNearEnd}
        albumId={albumId}
        extraItems={extraItems}
      />
      <AlbumPicker
        mediaIds={albumFor}
        onClose={() => setAlbumFor(null)}
        onAdded={selection.stop}
      />
      <ConfirmDialog
        open={confirming}
        title={
          trashFor.length === 1 ? "Move to Trash?" : `Move ${plural(trashFor.length, "memory", "memories")} to Trash?`
        }
        description={`${single ? `“${displayName(single.fileName)}”` : trashFor.length === 1 ? "It" : "They"} will leave the library for both of you. You can restore from Trash for 30 days.`}
        confirmLabel="Move to Trash"
        loading={busy}
        onConfirm={() => void confirmTrash()}
        onCancel={() => setConfirming(false)}
      />
    </>
  );

  return { open, tile, selection, overlays };
}

export function MediaSections({
  sections,
  layout,
  renderTile,
}: {
  sections: MediaSection[];
  layout: Layout;
  renderTile: (item: MediaItem, bare?: boolean) => React.ReactNode;
}) {
  return (
    <div className="space-y-10">
      {sections.map((section) => (
        <section
          key={section.key}
          className={cn(
            "gallery",
            sections.length > 1 && "[contain-intrinsic-size:auto_900px] [content-visibility:auto]"
          )}
        >
          {section.heading}
          <div className="gallery-grid" data-layout={layout}>
            {section.items.map((item) => (
              <div
                key={item.id}
                style={{ "--span": masonrySpan(item) } as React.CSSProperties}
              >
                {renderTile(item, layout === "compact")}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export function GridSkeleton({ video = false }: { video?: boolean }) {
  const spans = [58, 32, 46, 40, 62, 36, 50, 34, 44, 60, 38, 48];
  return (
    <div className="gallery" role="status" aria-label="Loading memories">
      <div
        className={video ? "grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-3" : "gallery-grid"}
        data-layout="masonry"
      >
        {spans.map((span, i) =>
          video ? (
            <div key={i} className="skeleton aspect-video" />
          ) : (
            <div key={i} style={{ "--span": span } as React.CSSProperties}>
              <div className="skeleton h-full" />
            </div>
          )
        )}
      </div>
    </div>
  );
}
