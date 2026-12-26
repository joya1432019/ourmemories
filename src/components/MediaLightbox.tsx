"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, type PanInfo } from "motion/react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FolderPlus,
  Info,
  Pause,
  Pencil,
  Play,
  Star,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { AlbumSummary, MediaItem } from "@/types/api";
import { formatBytes, formatDate, formatDuration } from "@/lib/format";
import { ConfirmDialog } from "./ConfirmDialog";
import { useToast } from "./ToastProvider";

interface MediaLightboxProps {
  items: MediaItem[];
  activeIndex: number | null;
  albums?: AlbumSummary[];
  onClose: () => void;
  onIndexChange: (index: number) => void;
  onItemUpdated: (item: MediaItem) => void;
  onItemDeleted: (mediaId: string) => void;
  onRemoveFromAlbum?: (mediaId: string) => Promise<void>;
}

const SLIDESHOW_MS = 4500;

export function MediaLightbox({
  items,
  activeIndex,
  albums = [],
  onClose,
  onIndexChange,
  onItemUpdated,
  onItemDeleted,
  onRemoveFromAlbum,
}: MediaLightboxProps) {
  const { toast } = useToast();
  const [showInfo, setShowInfo] = useState(false);
  const [showAlbumPicker, setShowAlbumPicker] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mediaLoadError, setMediaLoadError] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [slideshowPlaying, setSlideshowPlaying] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const filmstripRef = useRef<HTMLDivElement | null>(null);

  const item = activeIndex !== null ? items[activeIndex] ?? null : null;
  const hasPrev = activeIndex !== null && activeIndex > 0;
  const hasNext = activeIndex !== null && activeIndex < items.length - 1;

  // Derived reset pattern (avoids cascading setState inside useEffect)
  const [prevItemId, setPrevItemId] = useState<string | null>(item?.id ?? null);
  if ((item?.id ?? null) !== prevItemId) {
    setPrevItemId(item?.id ?? null);
    if (mediaLoadError) setMediaLoadError(false);
    if (showAlbumPicker) setShowAlbumPicker(false);
    if (zoomed) setZoomed(false);
    if (editingName) setEditingName(false);
    if (item && item.fileName !== nameDraft) setNameDraft(item.fileName);
  }

  const handlePrev = useCallback(() => {
    if (hasPrev && activeIndex !== null) onIndexChange(activeIndex - 1);
  }, [hasPrev, activeIndex, onIndexChange]);

  const handleNext = useCallback(() => {
    if (hasNext && activeIndex !== null) onIndexChange(activeIndex + 1);
  }, [hasNext, activeIndex, onIndexChange]);

  // Auto-advance slideshow for photos
  useEffect(() => {
    if (!slideshowPlaying || !item || confirmDeleteOpen) return;
    if (item.mediaType === "video") return;
    const timer = setTimeout(() => {
      if (hasNext && activeIndex !== null) onIndexChange(activeIndex + 1);
      else if (items.length > 1) onIndexChange(0);
      else setSlideshowPlaying(false);
    }, SLIDESHOW_MS);
    return () => clearTimeout(timer);
  }, [
    slideshowPlaying,
    item,
    confirmDeleteOpen,
    hasNext,
    activeIndex,
    items.length,
    onIndexChange,
  ]);

  // Center active thumbnail in filmstrip
  useEffect(() => {
    if (!item || !filmstripRef.current) return;
    const el = filmstripRef.current.querySelector<HTMLButtonElement>(
      `[data-thumb-id="${item.id}"]`
    );
    el?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [item]);

  useEffect(() => {
    if (!item || confirmDeleteOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (editingName) return;
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") handlePrev();
      else if (e.key === "ArrowRight") handleNext();
      else if (e.key.toLowerCase() === "i") setShowInfo((v) => !v);
      else if (e.key === " ") {
        e.preventDefault();
        if (item.mediaType === "photo") setSlideshowPlaying((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [item, confirmDeleteOpen, editingName, onClose, handlePrev, handleNext]);

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (zoomed) return;
    if (info.offset.x < -75 || info.velocity.x < -450) {
      handleNext();
    } else if (info.offset.x > 75 || info.velocity.x > 450) {
      handlePrev();
    }
  };

  const toggleFavorite = async () => {
    if (!item || busy) return;
    const optimistic = !item.isFavorite;
    onItemUpdated({ ...item, isFavorite: optimistic });
    try {
      const res = await fetch(`/api/media/${item.id}/favorite`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to update favorite");
      onItemUpdated({ ...item, isFavorite: Boolean(data.isFavorite) });
      toast(data.isFavorite ? "Added to favorites" : "Removed from favorites");
    } catch (err) {
      onItemUpdated({ ...item, isFavorite: !optimistic });
      toast(err instanceof Error ? err.message : "Action failed", "error");
    }
  };

  const addToAlbum = async (albumId: string, albumName: string) => {
    if (!item || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/albums/${albumId}/media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaIds: [item.id] }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to add to album");
      onItemUpdated({ ...item, albumId, albumName });
      toast(`Added to "${albumName}"`);
      setShowAlbumPicker(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Action failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const saveRename = async () => {
    if (!item || !nameDraft.trim() || nameDraft.trim() === item.fileName) {
      setEditingName(false);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/media/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: nameDraft.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rename failed");
      onItemUpdated({ ...item, fileName: nameDraft.trim() });
      setEditingName(false);
      toast("Memory renamed");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to rename", "error");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!item) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/media/${item.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed");
      setConfirmDeleteOpen(false);
      toast("Moved to Trash (recoverable for 30 days)", "info");
      onItemDeleted(item.id);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to move to Trash", "error");
      setConfirmDeleteOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {item && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[70] flex flex-col bg-[#040203]/97 backdrop-blur-xl"
            role="dialog"
            aria-modal="true"
            aria-label={item.fileName}
          >
            {/* Slideshow progress bar */}
            {slideshowPlaying && item.mediaType === "photo" && (
              <motion.div
                key={`progress-${item.id}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: SLIDESHOW_MS / 1000, ease: "linear" }}
                className="h-0.5 origin-left bg-gradient-to-r from-burgundy-glow via-gold to-gold-soft"
              />
            )}

            {/* Top Chrome Bar */}
            <div className="flex items-center justify-between gap-2 border-b border-cream/8 px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-3">
              <div className="min-w-0">
                <p className="truncate font-display text-lg text-cream sm:text-xl">
                  {item.fileName}
                </p>
                <p className="truncate text-[11px] text-stone-warm sm:text-xs">
                  {activeIndex !== null ? `${activeIndex + 1} / ${items.length} · ` : ""}
                  {formatDate(item.capturedAt || item.createdAt)} ·{" "}
                  <span className="text-cream-muted">{item.uploadedBy.displayName}</span>
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                {item.mediaType === "photo" && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSlideshowPlaying((v) => !v)}
                      title={slideshowPlaying ? "Pause slideshow (Space)" : "Play slideshow (Space)"}
                      className={`hidden rounded-xl border p-2 transition sm:inline-flex ${
                        slideshowPlaying
                          ? "border-gold/50 bg-gold/15 text-gold"
                          : "border-cream/10 bg-cream/5 text-cream-muted hover:text-cream"
                      }`}
                    >
                      {slideshowPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoomed((z) => !z)}
                      title={zoomed ? "Reset zoom" : "Zoom in"}
                      className={`rounded-xl border p-2 transition ${
                        zoomed
                          ? "border-gold/50 bg-gold/15 text-gold"
                          : "border-cream/10 bg-cream/5 text-cream-muted hover:text-cream"
                      }`}
                    >
                      {zoomed ? (
                        <ZoomOut className="h-4 w-4" />
                      ) : (
                        <ZoomIn className="h-4 w-4" />
                      )}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={toggleFavorite}
                  title={item.isFavorite ? "Remove favorite" : "Add to favorites"}
                  className={`rounded-xl border p-2 transition active:scale-90 ${
                    item.isFavorite
                      ? "border-gold/50 bg-gold/15 text-gold"
                      : "border-cream/10 bg-cream/5 text-cream-muted hover:text-cream"
                  }`}
                >
                  <Star className={`h-4 w-4 ${item.isFavorite ? "fill-gold" : ""}`} />
                </button>

                {albums.length > 0 && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowAlbumPicker((v) => !v)}
                      title="Add to album"
                      className="rounded-xl border border-cream/10 bg-cream/5 p-2 text-cream-muted transition hover:text-cream active:scale-90"
                    >
                      <FolderPlus className="h-4 w-4" />
                    </button>
                    <AnimatePresence>
                      {showAlbumPicker && (
                        <motion.div
                          initial={{ opacity: 0, y: 6, scale: 0.96 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 4, scale: 0.96 }}
                          className="glass-panel-gold absolute right-0 top-12 z-30 w-56 rounded-2xl p-2 shadow-2xl"
                        >
                          <p className="px-2.5 py-1 text-[10px] uppercase tracking-[0.18em] text-gold">
                            Add to Album
                          </p>
                          <div className="mt-1 max-h-56 space-y-0.5 overflow-y-auto">
                            {albums.map((a) => (
                              <button
                                key={a.id}
                                type="button"
                                onClick={() => addToAlbum(a.id, a.name)}
                                className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs text-cream-muted transition hover:bg-cream/8 hover:text-cream"
                              >
                                <span className="truncate">{a.name}</span>
                                <span className="ml-2 text-[10px] text-stone-warm tabular-nums">
                                  {a.itemCount}
                                </span>
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                <a
                  href={item.downloadUrl}
                  title="Download original"
                  className="hidden rounded-xl border border-cream/10 bg-cream/5 p-2 text-cream-muted transition hover:text-cream sm:inline-flex"
                >
                  <Download className="h-4 w-4" />
                </a>

                <button
                  type="button"
                  onClick={() => setShowInfo((v) => !v)}
                  title="Details & rename (I)"
                  className={`rounded-xl border p-2 transition active:scale-90 ${
                    showInfo
                      ? "border-gold/45 bg-gold/12 text-gold"
                      : "border-cream/10 bg-cream/5 text-cream-muted hover:text-cream"
                  }`}
                >
                  <Info className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  title="Move to Trash"
                  className="rounded-xl border border-rose-muted/28 bg-burgundy-deep/65 p-2 text-rose-soft transition hover:border-rose-muted/50 hover:bg-burgundy active:scale-90"
                >
                  <Trash2 className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  title="Close viewer (Esc)"
                  className="ml-0.5 rounded-xl border border-cream/12 bg-cream/8 p-2 text-cream transition hover:bg-cream/14 active:scale-90"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Main Interactive Stage */}
            <div className="relative flex min-h-0 flex-1 overflow-hidden">
              <div className="relative flex flex-1 items-center justify-center overflow-hidden p-3 sm:p-7">
                {hasPrev && (
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous memory"
                    className="absolute left-3 top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-cream/14 bg-black/55 p-3 text-cream-muted backdrop-blur-md transition hover:border-gold/45 hover:text-cream sm:inline-flex"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                )}

                {mediaLoadError ? (
                  <div className="glass-panel max-w-md rounded-3xl p-8 text-center">
                    <p className="font-display text-2xl text-cream">
                      Preview unavailable in this browser
                    </p>
                    <p className="mt-2 text-sm text-cream-muted">
                      Formats like HEIC or certain MOV codecs may not decode inline
                      outside Safari. The original file is safely preserved in Google Drive.
                    </p>
                    <a
                      href={item.downloadUrl}
                      className="btn-primary mt-5 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium"
                    >
                      <Download className="h-4 w-4" />
                      Download Original
                    </a>
                  </div>
                ) : item.mediaType === "video" ? (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.25 }}
                    className="flex h-full w-full items-center justify-center"
                  >
                    <video
                      src={item.streamUrl}
                      poster={item.thumbnailUrl}
                      controls
                      playsInline
                      preload="metadata"
                      onError={() => setMediaLoadError(true)}
                      className="max-h-full max-w-full rounded-2xl border border-cream/10 bg-black shadow-2xl"
                    />
                  </motion.div>
                ) : (
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={item.id}
                      src={item.streamUrl}
                      alt={item.fileName}
                      drag={!zoomed ? "x" : false}
                      dragConstraints={{ left: 0, right: 0 }}
                      dragElastic={0.28}
                      onDragEnd={handleDragEnd}
                      onDoubleClick={() => setZoomed((z) => !z)}
                      onError={() => setMediaLoadError(true)}
                      initial={{ opacity: 0, scale: 0.97 }}
                      animate={{
                        opacity: 1,
                        scale: zoomed ? 1.95 : 1,
                      }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                      className={`max-h-full max-w-full select-none rounded-xl object-contain shadow-2xl ${
                        zoomed ? "cursor-zoom-out" : "cursor-grab active:cursor-grabbing"
                      } ${slideshowPlaying && !zoomed ? "ken-burns" : ""}`}
                    />
                  </AnimatePresence>
                )}

                {hasNext && (
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next memory"
                    className="absolute right-3 top-1/2 z-10 hidden -translate-y-1/2 rounded-full border border-cream/14 bg-black/55 p-3 text-cream-muted backdrop-blur-md transition hover:border-gold/45 hover:text-cream sm:inline-flex"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                )}
              </div>

              {/* Metadata Drawer: Bottom sheet on mobile, right rail on desktop */}
              <AnimatePresence>
                {showInfo && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setShowInfo(false)}
                      className="fixed inset-0 z-20 bg-black/60 backdrop-blur-sm sm:hidden"
                    />
                    <motion.aside
                      initial={{ y: "100%", opacity: 0.6 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: "100%", opacity: 0 }}
                      transition={{ type: "spring", stiffness: 360, damping: 34 }}
                      className="pb-safe fixed inset-x-0 bottom-0 z-30 max-h-[76vh] overflow-y-auto rounded-t-3xl border-t border-gold/25 bg-velvet/96 p-6 backdrop-blur-2xl sm:static sm:z-auto sm:max-h-none sm:w-80 sm:shrink-0 sm:rounded-none sm:border-l sm:border-t-0 sm:border-cream/10"
                    >
                      <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-cream/20 sm:hidden" />
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] uppercase tracking-[0.2em] text-gold">
                          Memory Details
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowInfo(false)}
                          className="rounded-lg p-1 text-stone-warm hover:text-cream sm:hidden"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      <dl className="mt-5 space-y-4 text-sm">
                        <div>
                          <div className="flex items-center justify-between">
                            <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                              File Name
                            </dt>
                            {!editingName && (
                              <button
                                type="button"
                                onClick={() => {
                                  setNameDraft(item.fileName);
                                  setEditingName(true);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] text-gold transition hover:text-gold-soft"
                              >
                                <Pencil className="h-3 w-3" /> Rename
                              </button>
                            )}
                          </div>
                          {editingName ? (
                            <div className="mt-2 flex items-center gap-1.5">
                              <input
                                type="text"
                                value={nameDraft}
                                onChange={(e) => setNameDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") void saveRename();
                                  if (e.key === "Escape") setEditingName(false);
                                }}
                                autoFocus
                                className="input-editorial min-w-0 flex-1 rounded-lg px-2.5 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void saveRename()}
                                className="rounded-lg bg-gold/20 p-1.5 text-gold hover:bg-gold/30"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <dd className="mt-1 break-all text-cream">{item.fileName}</dd>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                              File Size
                            </dt>
                            <dd className="mt-1 tabular-nums text-cream">
                              {formatBytes(item.fileSize)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                              Type
                            </dt>
                            <dd className="mt-1 capitalize text-cream">{item.mediaType}</dd>
                          </div>
                        </div>

                        <div>
                          <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                            Format
                          </dt>
                          <dd className="mt-1 font-mono text-xs text-cream-muted">
                            {item.mimeType}
                          </dd>
                        </div>

                        {item.width && item.height && (
                          <div>
                            <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                              Dimensions
                            </dt>
                            <dd className="mt-1 tabular-nums text-cream">
                              {item.width} × {item.height} px
                            </dd>
                          </div>
                        )}

                        {item.mediaType === "video" && item.durationSeconds && (
                          <div>
                            <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                              Duration
                            </dt>
                            <dd className="mt-1 tabular-nums text-cream">
                              {formatDuration(item.durationSeconds)}
                            </dd>
                          </div>
                        )}

                        <div>
                          <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                            Uploaded By
                          </dt>
                          <dd className="mt-1 text-cream">
                            {item.uploadedBy.displayName}{" "}
                            <span className="text-stone-warm">
                              (@{item.uploadedBy.username})
                            </span>
                          </dd>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                              Uploaded
                            </dt>
                            <dd className="mt-1 text-xs text-cream">
                              {formatDate(item.createdAt)}
                            </dd>
                          </div>
                          {item.capturedAt && (
                            <div>
                              <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                                Captured
                              </dt>
                              <dd className="mt-1 text-xs text-cream">
                                {formatDate(item.capturedAt)}
                              </dd>
                            </div>
                          )}
                        </div>

                        <div>
                          <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                            Google Drive File ID
                          </dt>
                          <dd className="mt-1 break-all rounded-lg border border-cream/8 bg-obsidian/70 px-2.5 py-2 font-mono text-[11px] text-gold-soft/90">
                            {item.driveFileId}
                          </dd>
                        </div>
                      </dl>

                      <div className="mt-6 space-y-2">
                        <a
                          href={item.downloadUrl}
                          className="btn-primary flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium sm:hidden"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download Original
                        </a>

                        {onRemoveFromAlbum && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              try {
                                await onRemoveFromAlbum(item.id);
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className="btn-secondary w-full rounded-xl px-4 py-2.5 text-xs font-medium"
                          >
                            Remove from this album
                          </button>
                        )}
                      </div>
                    </motion.aside>
                  </>
                )}
              </AnimatePresence>
            </div>

            {/* Bottom Thumbnail Filmstrip Scrubber */}
            {items.length > 1 && (
              <div className="pb-safe border-t border-cream/8 bg-obsidian/80 px-3 py-2.5 backdrop-blur-xl">
                <div
                  ref={filmstripRef}
                  className="no-scrollbar mx-auto flex max-w-4xl items-center gap-1.5 overflow-x-auto"
                >
                  {items.map((thumb, i) => {
                    const isActive = thumb.id === item.id;
                    return (
                      <button
                        key={thumb.id}
                        type="button"
                        data-thumb-id={thumb.id}
                        onClick={() => onIndexChange(i)}
                        aria-label={`View ${thumb.fileName}`}
                        className={`relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border transition sm:h-12 sm:w-12 ${
                          isActive
                            ? "scale-105 border-gold ring-2 ring-gold/35"
                            : "border-cream/10 opacity-45 hover:opacity-90"
                        }`}
                      >
                        <img
                          src={thumb.thumbnailUrl}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        {thumb.mediaType === "video" && (
                          <Play className="absolute bottom-0.5 right-0.5 h-2.5 w-2.5 fill-cream text-cream drop-shadow" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Move to Google Drive Trash?"
        description={`"${item?.fileName ?? "This item"}" will be removed from Our Memories and moved to Google Drive Trash, where it remains recoverable for 30 days.`}
        confirmLabel="Move to Trash"
        destructive
        loading={busy}
        onConfirm={confirmDelete}
        onCancel={() => !busy && setConfirmDeleteOpen(false)}
      />
    </>
  );
}
