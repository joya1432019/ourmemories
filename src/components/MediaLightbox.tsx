"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FolderPlus,
  Info,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { AlbumSummary, MediaItem } from "@/types/api";
import { formatBytes, formatDate, formatDuration } from "@/lib/format";
import { ConfirmDialog } from "./ConfirmDialog";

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
  const [showInfo, setShowInfo] = useState(false);
  const [showAlbumPicker, setShowAlbumPicker] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [mediaLoadError, setMediaLoadError] = useState(false);

  const item = activeIndex !== null ? items[activeIndex] ?? null : null;
  const hasPrev = activeIndex !== null && activeIndex > 0;
  const hasNext = activeIndex !== null && activeIndex < items.length - 1;

  const [prevItemId, setPrevItemId] = useState<string | null>(item?.id ?? null);
  if ((item?.id ?? null) !== prevItemId) {
    setPrevItemId(item?.id ?? null);
    if (mediaLoadError) setMediaLoadError(false);
    if (feedback !== null) setFeedback(null);
    if (showAlbumPicker) setShowAlbumPicker(false);
  }

  const handlePrev = useCallback(() => {
    if (hasPrev && activeIndex !== null) onIndexChange(activeIndex - 1);
  }, [hasPrev, activeIndex, onIndexChange]);

  const handleNext = useCallback(() => {
    if (hasNext && activeIndex !== null) onIndexChange(activeIndex + 1);
  }, [hasNext, activeIndex, onIndexChange]);

  useEffect(() => {
    if (!item || confirmDeleteOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft") handlePrev();
      else if (e.key === "ArrowRight") handleNext();
      else if (e.key.toLowerCase() === "i") setShowInfo((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [item, confirmDeleteOpen, onClose, handlePrev, handleNext]);

  const toggleFavorite = async () => {
    if (!item || busy) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/media/${item.id}/favorite`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to update favorite");
      onItemUpdated({ ...item, isFavorite: Boolean(data.isFavorite) });
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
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
      setFeedback(`Added to "${albumName}"`);
      setShowAlbumPicker(false);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Action failed");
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
      onItemDeleted(item.id);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Unable to move to Trash");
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
            className="fixed inset-0 z-[70] flex flex-col bg-[#050304]/96 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label={item.fileName}
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between gap-4 border-b border-cream/8 px-4 py-3 sm:px-6">
              <div className="min-w-0">
                <p className="truncate font-display text-lg text-cream sm:text-xl">
                  {item.fileName}
                </p>
                <p className="text-xs text-stone-warm">
                  {formatDate(item.capturedAt || item.createdAt)} · Uploaded by{" "}
                  <span className="text-cream-muted">{item.uploadedBy.displayName}</span>
                  {item.mediaType === "video" && item.durationSeconds
                    ? ` · ${formatDuration(item.durationSeconds)}`
                    : ""}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={toggleFavorite}
                  disabled={busy}
                  title={item.isFavorite ? "Remove favorite" : "Add to favorites"}
                  className={`rounded-xl border p-2 transition ${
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
                      className="rounded-xl border border-cream/10 bg-cream/5 p-2 text-cream-muted transition hover:text-cream"
                    >
                      <FolderPlus className="h-4 w-4" />
                    </button>
                    {showAlbumPicker && (
                      <div className="glass-panel-gold absolute right-0 top-12 z-20 w-56 rounded-xl p-2 shadow-2xl">
                        <p className="px-2 py-1 text-[11px] uppercase tracking-[0.16em] text-gold">
                          Add to Album
                        </p>
                        <div className="mt-1 max-h-56 space-y-1 overflow-y-auto">
                          {albums.map((a) => (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => addToAlbum(a.id, a.name)}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-cream-muted transition hover:bg-cream/8 hover:text-cream"
                            >
                              <span className="truncate">{a.name}</span>
                              <span className="ml-2 text-[10px] text-stone-warm">
                                {a.itemCount}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <a
                  href={item.downloadUrl}
                  title="Download original file"
                  className="rounded-xl border border-cream/10 bg-cream/5 p-2 text-cream-muted transition hover:text-cream"
                >
                  <Download className="h-4 w-4" />
                </a>

                <button
                  type="button"
                  onClick={() => setShowInfo((v) => !v)}
                  title="File metadata"
                  className={`rounded-xl border p-2 transition ${
                    showInfo
                      ? "border-gold/40 bg-gold/10 text-gold"
                      : "border-cream/10 bg-cream/5 text-cream-muted hover:text-cream"
                  }`}
                >
                  <Info className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  title="Move to Google Drive Trash"
                  className="rounded-xl border border-rose-muted/25 bg-burgundy-deep/60 p-2 text-rose-soft transition hover:border-rose-muted/50 hover:bg-burgundy"
                >
                  <Trash2 className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  title="Close viewer (Esc)"
                  className="ml-1 rounded-xl border border-cream/10 bg-cream/5 p-2 text-cream-muted transition hover:text-cream"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {feedback && (
              <div className="border-b border-gold/20 bg-burgundy-deep/70 px-6 py-2 text-center text-xs text-cream">
                {feedback}
              </div>
            )}

            {/* Main Viewer Area */}
            <div className="relative flex min-h-0 flex-1 overflow-hidden">
              <div className="relative flex flex-1 items-center justify-center p-4 sm:p-8">
                {hasPrev && (
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous memory"
                    className="absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-cream/12 bg-black/55 p-2.5 text-cream-muted backdrop-blur transition hover:border-gold/40 hover:text-cream sm:left-6 sm:p-3"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                )}

                {mediaLoadError ? (
                  <div className="glass-panel max-w-md rounded-2xl p-8 text-center">
                    <p className="font-display text-2xl text-cream">
                      Preview unavailable in this browser
                    </p>
                    <p className="mt-2 text-sm text-cream-muted">
                      Formats like HEIC or certain MOV codecs may not decode inline
                      outside Safari. The original file is safely preserved in Google Drive.
                    </p>
                    <a
                      href={item.downloadUrl}
                      className="btn-primary mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium"
                    >
                      <Download className="h-4 w-4" />
                      Download Original
                    </a>
                  </div>
                ) : item.mediaType === "video" ? (
                  <video
                    key={item.id}
                    src={item.streamUrl}
                    poster={item.thumbnailUrl}
                    controls
                    playsInline
                    preload="metadata"
                    onError={() => setMediaLoadError(true)}
                    className="max-h-full max-w-full rounded-xl border border-cream/8 bg-black shadow-2xl"
                  />
                ) : (
                  <motion.img
                    key={item.id}
                    initial={{ opacity: 0, scale: 0.985 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.25 }}
                    src={item.streamUrl}
                    alt={item.fileName}
                    onError={() => setMediaLoadError(true)}
                    className="max-h-full max-w-full rounded-lg object-contain shadow-2xl"
                  />
                )}

                {hasNext && (
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next memory"
                    className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full border border-cream/12 bg-black/55 p-2.5 text-cream-muted backdrop-blur transition hover:border-gold/40 hover:text-cream sm:right-6 sm:p-3"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                )}
              </div>

              {/* Metadata Side Drawer */}
              <AnimatePresence>
                {showInfo && (
                  <motion.aside
                    initial={{ x: 320, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: 320, opacity: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="w-80 shrink-0 overflow-y-auto border-l border-cream/10 bg-velvet/95 p-6"
                  >
                    <p className="text-[11px] uppercase tracking-[0.2em] text-gold">
                      Memory Details
                    </p>
                    <dl className="mt-5 space-y-4 text-sm">
                      <div>
                        <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                          Original Name
                        </dt>
                        <dd className="mt-1 break-all text-cream">{item.fileName}</dd>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                            File Size
                          </dt>
                          <dd className="mt-1 text-cream">{formatBytes(item.fileSize)}</dd>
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
                          MIME Format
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
                          <dd className="mt-1 text-cream">
                            {item.width} × {item.height} px
                          </dd>
                        </div>
                      )}
                      {item.mediaType === "video" && item.durationSeconds && (
                        <div>
                          <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                            Duration
                          </dt>
                          <dd className="mt-1 text-cream">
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
                      <div>
                        <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                          Upload Date
                        </dt>
                        <dd className="mt-1 text-cream">{formatDate(item.createdAt)}</dd>
                      </div>
                      {item.capturedAt && (
                        <div>
                          <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                            Captured Date
                          </dt>
                          <dd className="mt-1 text-cream">
                            {formatDate(item.capturedAt)}
                          </dd>
                        </div>
                      )}
                      <div>
                        <dt className="text-[11px] uppercase tracking-wider text-stone-warm">
                          Google Drive File ID
                        </dt>
                        <dd className="mt-1 break-all rounded-lg border border-cream/8 bg-obsidian/70 px-2.5 py-2 font-mono text-[11px] text-gold-soft/90">
                          {item.driveFileId}
                        </dd>
                      </div>
                    </dl>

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
                        className="btn-secondary mt-6 w-full rounded-xl px-4 py-2.5 text-xs font-medium"
                      >
                        Remove from this album
                      </button>
                    )}
                  </motion.aside>
                )}
              </AnimatePresence>
            </div>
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
