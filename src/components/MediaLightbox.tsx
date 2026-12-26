"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { motion, useTransform } from "motion/react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FolderPlus,
  Heart,
  Info,
  Pause,
  Play,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { MediaItem } from "@/types/api";
import { cn, displayName } from "@/lib/format";
import { publishMedia } from "@/lib/media-bus";
import { rememberViewed } from "@/lib/recently-viewed";
import { useMediaActions } from "@/lib/use-media-actions";
import { SLIDE_GAP, useStageGestures } from "@/lib/use-stage-gestures";
import { AlbumPicker } from "./AlbumPicker";
import { ConfirmDialog } from "./Dialog";
import type { MenuItem } from "./Menu";
import { useDates } from "./TimeZone";
import { VideoPlayer } from "./VideoPlayer";
import { ViewerInfo } from "./ViewerInfo";

const SLIDESHOW_MS = 4500;
const FILMSTRIP_REACH = 14;

interface MediaLightboxProps {
  items: MediaItem[];
  activeId: string | null;
  onChange: (id: string) => void;
  onClose: () => void;
  /** Called as the viewer approaches the last loaded item. */
  onNearEnd?: () => void;
  albumId?: string;
  extraItems?: (item: MediaItem) => MenuItem[];
}

export function MediaLightbox(props: MediaLightboxProps) {
  const index = props.items.findIndex((m) => m.id === props.activeId);
  if (index < 0) return null;
  return <Viewer {...props} index={index} />;
}

function Viewer({
  items,
  index,
  onChange,
  onClose,
  onNearEnd,
  albumId,
  extraItems,
}: MediaLightboxProps & { index: number }) {
  const item = items[index]!;
  const isPhoto = item.mediaType === "photo";
  const dates = useDates();
  const actions = useMediaActions();
  const dialog = useRef<HTMLDialogElement>(null);
  const [chrome, setChrome] = useState(true);
  const [showInfo, setShowInfo] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [slideshow, setSlideshow] = useState(false);
  const [albumFor, setAlbumFor] = useState<string[] | null>(null);
  const [albumsVersion, setAlbumsVersion] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<number | null>(null);
  const stage = useRef<HTMLDivElement>(null);

  const gestures = useStageGestures(stage, {
    zoomable: isPhoto,
    hasPrev: index > 0,
    hasNext: index < items.length - 1,
    onStep: (direction) => void step(direction),
    onDismiss: onClose,
    onTap: () => setChrome((v) => !v),
    onZoomChange: setZoomed,
  });
  const { trackX, pullY, resetZoom, slide } = gestures;
  const backdrop = useTransform(pullY, [0, 320], [1, 0.25]);

  const step = async (direction: 1 | -1) => {
    // Pressing again mid-slide jumps ahead instead of waiting for the animation.
    const from = pending.current ?? index;
    const next = items[from + direction];
    if (!next) return;
    const interrupted = pending.current !== null;
    pending.current = from + direction;
    if (!interrupted) {
      resetZoom();
      await slide(direction);
      const landed = items[pending.current];
      pending.current = null;
      if (landed) onChange(landed.id);
    }
  };

  useLayoutEffect(() => {
    dialog.current!.showModal();
    dialog.current!.focus();
    const el = dialog.current!;
    return () => el.close();
  }, []);

  // The new item is now the centre slide, so the strip goes back to rest in the same frame.
  useLayoutEffect(() => {
    trackX.jump(0);
  }, [item.id, trackX]);

  const nearEnd = useEffectEvent(() => {
    if (index >= items.length - 5) onNearEnd?.();
  });
  useEffect(() => {
    nearEnd();
    rememberViewed(item);
  }, [item]);

  const advance = useEffectEvent(() => {
    if (index < items.length - 1) void step(1);
    else onChange(items[0]!.id);
  });
  useEffect(() => {
    if (!slideshow || !isPhoto || confirming || albumFor) return;
    const timer = setTimeout(advance, SLIDESHOW_MS);
    return () => clearTimeout(timer);
  }, [slideshow, isPhoto, confirming, albumFor, item.id]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || confirming || albumFor) return;
    if ((e.target as Element).closest("input:not([type=range]), textarea, [role=menu]")) return;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => void step(-1),
      ArrowRight: () => void step(1),
      i: () => setShowInfo((v) => !v),
      h: () => void actions.toggleFavorite(item),
      d: () => void actions.download([item]),
      Delete: () => setConfirming(true),
      Backspace: () => setConfirming(true),
      ...(isPhoto && {
        s: () => setSlideshow((v) => !v),
        "+": () => gestures.zoomTo(gestures.scale.get() * 1.6, undefined, true),
        "=": () => gestures.zoomTo(gestures.scale.get() * 1.6, undefined, true),
        "-": () => gestures.zoomTo(gestures.scale.get() / 1.6, undefined, true),
        "0": () => gestures.zoomTo(1, undefined, true),
      }),
    };
    const action = keys[e.key];
    if (!action) return;
    e.preventDefault();
    action();
  };

  const confirmTrash = async () => {
    setBusy(true);
    const neighbour = items[index + 1] ?? items[index - 1];
    const [removed] = await actions.moveToTrash([item.id]);
    setBusy(false);
    setConfirming(false);
    if (!removed) return;
    if (neighbour) onChange(neighbour.id);
    else onClose();
    publishMedia({ kind: "remove", ids: [removed] });
  };

  const name = displayName(item.fileName);
  const strip = items.slice(Math.max(0, index - FILMSTRIP_REACH), index + FILMSTRIP_REACH + 1);

  const mainActions = (
    <>
      <button
        type="button"
        className="icon-btn"
        aria-label={item.isFavorite ? "Remove from favorites" : "Add to favorites"}
        aria-pressed={item.isFavorite}
        title="Favorite (H)"
        onClick={() => void actions.toggleFavorite(item)}
      >
        <motion.span
          key={String(item.isFavorite)}
          initial={{ scale: 0.7 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 500, damping: 18 }}
        >
          <Heart className={cn("size-5", item.isFavorite && "fill-current")} />
        </motion.span>
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="Add to album"
        title="Add to album"
        onClick={() => setAlbumFor([item.id])}
      >
        <FolderPlus className="size-5" />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="Download original"
        title="Download original (D)"
        onClick={() => void actions.download([item])}
      >
        <Download className="size-5" />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="Details"
        aria-pressed={showInfo}
        title="Details (I)"
        onClick={() => setShowInfo((v) => !v)}
      >
        <Info className="size-5" />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="Move to Trash"
        title="Move to Trash (Delete)"
        onClick={() => setConfirming(true)}
      >
        <Trash2 className="size-5" />
      </button>
    </>
  );

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-label={name}
      onKeyDown={onKeyDown}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (showInfo) setShowInfo(false);
        else onClose();
      }}
      onClose={() => dialog.current && !dialog.current.open && onClose()}
      className="on-dark fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent text-ink outline-none"
    >
      <motion.div style={{ opacity: backdrop }} className="absolute inset-0 bg-[#080707]" />

      <div className="relative flex h-full">
        <div className="relative flex min-w-0 flex-1 flex-col">
          <header
            className={cn(
              "absolute inset-x-0 top-0 z-10 flex items-center gap-2 bg-linear-to-b from-black/60 to-transparent px-2 pb-8 pt-[max(0.5rem,env(safe-area-inset-top))] transition-opacity duration-200 sm:px-4",
              !chrome && "pointer-events-none opacity-0",
            )}
          >
            <button
              type="button"
              className="icon-btn text-ink"
              aria-label="Close"
              title="Close (Esc)"
              onClick={onClose}
            >
              <X className="size-6" />
            </button>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate">
                {dates.date(item.capturedAt ?? item.createdAt, { dateStyle: "long" })}
              </p>
              <p className="truncate text-sm text-ink-2">{name}</p>
            </div>
            {isPhoto && (
              <>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={slideshow ? "Stop slideshow" : "Play slideshow"}
                  aria-pressed={slideshow}
                  title="Slideshow (S)"
                  onClick={() => setSlideshow((v) => !v)}
                >
                  {slideshow ? <Pause className="size-5" /> : <Play className="size-5" />}
                </button>
                <button
                  type="button"
                  className="icon-btn hidden sm:inline-grid"
                  aria-label={zoomed ? "Zoom out" : "Zoom in"}
                  title="Zoom (+ and −)"
                  onClick={() => gestures.toggleZoom()}
                >
                  {zoomed ? <ZoomOut className="size-5" /> : <ZoomIn className="size-5" />}
                </button>
              </>
            )}
            <div className="hidden sm:flex">{mainActions}</div>
          </header>

          <div
            ref={stage}
            {...gestures.handlers}
            className={cn(
              "relative min-h-0 flex-1 touch-none select-none overflow-hidden",
              zoomed && "cursor-grab active:cursor-grabbing",
            )}
          >
            <motion.div style={{ x: trackX, y: pullY }} className="absolute inset-0">
              {[-1, 0, 1].map((offset) => {
                const slideItem = items[index + offset];
                return (
                  slideItem && (
                    <div
                      key={slideItem.id}
                      aria-hidden={offset !== 0}
                      className="absolute inset-y-0 w-full"
                      style={{ left: `calc(${offset} * (100% + ${SLIDE_GAP}px))` }}
                    >
                      {offset === 0 ? (
                        <motion.div
                          className="absolute inset-0"
                          style={{ scale: gestures.scale, x: gestures.panX, y: gestures.panY }}
                        >
                          <Slide item={slideItem} active fullSize={zoomed} />
                        </motion.div>
                      ) : (
                        <Slide item={slideItem} />
                      )}
                    </div>
                  )
                );
              })}
            </motion.div>

            {index > 0 && !zoomed && (
              <button
                type="button"
                aria-label="Previous"
                onClick={() => void step(-1)}
                className="icon-btn absolute left-3 top-1/2 hidden size-12 -translate-y-1/2 bg-black/35 text-ink sm:grid"
              >
                <ChevronLeft className="size-6" />
              </button>
            )}
            {index < items.length - 1 && !zoomed && (
              <button
                type="button"
                aria-label="Next"
                onClick={() => void step(1)}
                className="icon-btn absolute right-3 top-1/2 hidden size-12 -translate-y-1/2 bg-black/35 text-ink sm:grid"
              >
                <ChevronRight className="size-6" />
              </button>
            )}
          </div>

          <footer className={cn("shrink-0 pb-[env(safe-area-inset-bottom)]", !chrome && "hidden")}>
            {items.length > 1 && (
              <div className="no-scrollbar mx-auto hidden h-16 max-w-4xl items-center gap-1 overflow-x-auto px-4 sm:flex">
                {strip.map((thumb) => {
                  const active = thumb.id === item.id;
                  return (
                    <button
                      key={thumb.id}
                      type="button"
                      ref={(el) => {
                        if (active) el?.scrollIntoView({ inline: "center", block: "nearest" });
                      }}
                      aria-label={`View ${displayName(thumb.fileName)}`}
                      aria-current={active}
                      onClick={() => onChange(thumb.id)}
                      className={cn(
                        "h-11 shrink-0 overflow-hidden rounded-[2px] transition-[width,opacity] duration-300",
                        active ? "w-14 opacity-100" : "w-8 opacity-45 hover:opacity-90",
                      )}
                    >
                      <img
                        src={thumb.thumbnailUrl}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex justify-around px-2 py-1 sm:hidden">{mainActions}</div>
          </footer>
        </div>

        {showInfo && (
          <ViewerInfo
            key={item.id}
            item={item}
            albumId={albumId}
            albumsVersion={albumsVersion}
            extraItems={extraItems?.(item) ?? []}
            onClose={() => setShowInfo(false)}
            onLeave={onClose}
          />
        )}
      </div>

      <AlbumPicker
        mediaIds={albumFor}
        onClose={() => setAlbumFor(null)}
        onAdded={() => setAlbumsVersion((v) => v + 1)}
      />
      <ConfirmDialog
        open={confirming}
        title="Move to Trash?"
        description={`“${name}” will leave the library for both of you. You can restore it from Trash for 30 days.`}
        confirmLabel="Move to Trash"
        loading={busy}
        onConfirm={() => void confirmTrash()}
        onCancel={() => setConfirming(false)}
      />
    </dialog>
  );
}

/**
 * One memory, sized to its own shape. The grid thumbnail shows at once, a 2048px preview
 * replaces it, and the original file loads only when someone zooms in.
 */
function Slide({
  item,
  active = false,
  fullSize = false,
}: {
  item: MediaItem;
  active?: boolean;
  fullSize?: boolean;
}) {
  const [ratio, setRatio] = useState(item.width && item.height ? item.width / item.height : null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const decodable = !/heic|heif/.test(item.mimeType);
  const isVideo = item.mediaType === "video";

  return (
    <div className="absolute inset-0 grid place-items-center [container-type:size]">
      <div
        data-viewer-media={active ? "" : undefined}
        className="relative overflow-hidden"
        style={{
          aspectRatio: ratio ?? 1,
          width: `min(100cqw, calc(100cqh * ${ratio ?? 1}))`,
        }}
      >
        <img
          src={item.thumbnailUrl}
          alt={active && !isVideo ? displayName(item.fileName) : ""}
          draggable={false}
          onLoad={(e) => {
            if (ratio === null) setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight);
          }}
          className="absolute inset-0 size-full object-cover"
        />
        {!isVideo && !(previewFailed && !decodable) && (
          <img
            src={previewFailed ? item.streamUrl : `${item.thumbnailUrl}?size=large`}
            alt=""
            draggable={false}
            onError={() => setPreviewFailed(true)}
            className="absolute inset-0 size-full object-cover"
          />
        )}
        {fullSize && decodable && !isVideo && (
          <img
            src={item.streamUrl}
            alt=""
            draggable={false}
            className="absolute inset-0 size-full object-cover"
          />
        )}
        {isVideo && active && <VideoPlayer item={item} />}
      </div>
    </div>
  );
}
