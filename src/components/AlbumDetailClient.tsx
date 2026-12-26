"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Check,
  Image as ImageIcon,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { MediaItem } from "@/types/api";
import { formatDuration } from "@/lib/format";
import { ConfirmDialog } from "./ConfirmDialog";
import { MediaLightbox } from "./MediaLightbox";

interface AlbumDetailClientProps {
  initialAlbum: {
    id: string;
    name: string;
    description: string | null;
    coverMediaId: string | null;
    coverUrl: string | null;
  };
  initialItems: MediaItem[];
}

export function AlbumDetailClient({
  initialAlbum,
  initialItems,
}: AlbumDetailClientProps) {
  const router = useRouter();
  const [album, setAlbum] = useState(initialAlbum);
  const [items, setItems] = useState(initialItems);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState(album.name);
  const [editDesc, setEditDesc] = useState(album.description ?? "");
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [libraryItems, setLibraryItems] = useState<MediaItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const saveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/albums/${album.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          description: editDesc.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed.");
      setAlbum((prev) => ({
        ...prev,
        name: data.item.name,
        description: data.item.description,
      }));
      setEditOpen(false);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Unable to update album.");
    } finally {
      setBusy(false);
    }
  };

  const setAsCover = async (mediaId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/albums/${album.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coverMediaId: mediaId }),
      });
      if (!res.ok) throw new Error("Unable to set cover.");
      setAlbum((prev) => ({
        ...prev,
        coverMediaId: mediaId,
        coverUrl: `/api/media/${mediaId}/thumbnail`,
      }));
      setFeedback("Album cover updated.");
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const openPicker = async () => {
    setPickerOpen(true);
    setSelectedIds([]);
    try {
      const res = await fetch("/api/media?limit=60&page=1");
      const data = await res.json();
      if (res.ok) {
        const existingSet = new Set(items.map((i) => i.id));
        setLibraryItems(
          (data.items as MediaItem[]).filter((m) => !existingSet.has(m.id))
        );
      }
    } catch {
      setLibraryItems([]);
    }
  };

  const addSelected = async () => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/albums/${album.id}/media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaIds: selectedIds }),
      });
      if (!res.ok) throw new Error("Failed to add media.");
      const added = libraryItems.filter((m) => selectedIds.includes(m.id));
      setItems((prev) => [...added, ...prev]);
      setPickerOpen(false);
      setFeedback(`Added ${added.length} memory item(s) to album.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  const removeFromAlbum = async (mediaId: string) => {
    const res = await fetch(`/api/albums/${album.id}/media`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mediaIds: [mediaId] }),
    });
    if (res.ok) {
      setItems((prev) => {
        const next = prev.filter((m) => m.id !== mediaId);
        if (next.length === 0) setLightboxIndex(null);
        else if (lightboxIndex !== null && lightboxIndex >= next.length) {
          setLightboxIndex(next.length - 1);
        }
        return next;
      });
      setFeedback("Removed from album (media stays safely in your library).");
    }
  };

  const deleteAlbum = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/albums/${album.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Unable to delete album.");
      router.push("/albums");
      router.refresh();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Delete failed.");
      setConfirmDeleteOpen(false);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <Link
        href="/albums"
        className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-stone-warm transition hover:text-cream"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All Albums
      </Link>

      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-4xl font-light tracking-wide text-cream sm:text-5xl">
            {album.name}
          </h1>
          {album.description && (
            <p className="mt-2 max-w-2xl text-sm text-cream-muted">
              {album.description}
            </p>
          )}
          <p className="mt-2 text-xs text-stone-warm">
            {items.length} {items.length === 1 ? "memory" : "memories"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openPicker}
            className="btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-medium"
          >
            <Plus className="h-4 w-4 text-gold-soft" />
            Add Media
          </button>
          <button
            type="button"
            onClick={() => {
              setEditName(album.name);
              setEditDesc(album.description ?? "");
              setEditOpen(true);
            }}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-medium"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-muted/30 bg-burgundy-deep/60 px-4 py-2.5 text-xs font-medium text-rose-soft transition hover:bg-burgundy"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Album
          </button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-gold/25 bg-burgundy-deep/55 px-4 py-2.5 text-xs text-cream">
          {feedback}
        </div>
      )}

      {items.length === 0 ? (
        <div className="glass-panel rounded-3xl px-6 py-20 text-center">
          <p className="font-display text-2xl text-cream">This album is empty</p>
          <p className="mt-1.5 text-sm text-cream-muted">
            Add existing photos or videos from your shared library.
          </p>
          <button
            type="button"
            onClick={openPicker}
            className="btn-primary mt-6 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm"
          >
            <Plus className="h-4 w-4" />
            Add Media
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((item, idx) => (
            <div
              key={item.id}
              onClick={() => setLightboxIndex(idx)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter") setLightboxIndex(idx);
              }}
              className="group relative aspect-square cursor-pointer overflow-hidden rounded-2xl border border-cream/8 bg-velvet transition hover:border-gold/40"
            >
              <img
                src={item.thumbnailUrl}
                alt={item.fileName}
                loading="lazy"
                className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20 opacity-0 transition group-hover:opacity-100" />
              {item.mediaType === "video" && (
                <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] text-cream backdrop-blur">
                  <Play className="h-2.5 w-2.5 fill-cream" />
                  {formatDuration(item.durationSeconds)}
                </span>
              )}
              {album.coverMediaId === item.id && (
                <span className="absolute right-2.5 top-2.5 rounded-full border border-gold/45 bg-obsidian/75 px-2 py-0.5 text-[10px] uppercase tracking-wider text-gold">
                  Cover
                </span>
              )}
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-2.5 opacity-0 transition group-hover:opacity-100">
                <p className="truncate text-xs text-cream">{item.fileName}</p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void setAsCover(item.id);
                  }}
                  title="Set as album cover"
                  className="shrink-0 rounded-lg bg-black/65 p-1.5 text-gold-soft hover:bg-black"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Rename / Edit Modal */}
      <AnimatePresence>
        {editOpen && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
            <div
              onClick={() => !busy && setEditOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.form
              onSubmit={saveEdit}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="glass-panel-gold relative z-10 w-full max-w-md rounded-2xl p-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl text-cream">Edit Album</h2>
                <button type="button" onClick={() => setEditOpen(false)}>
                  <X className="h-4 w-4 text-stone-warm" />
                </button>
              </div>
              <div className="mt-5 space-y-4">
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="input-editorial w-full rounded-xl px-4 py-2.5 text-sm"
                />
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="Album description"
                  className="input-editorial w-full rounded-xl px-4 py-2.5 text-sm"
                />
              </div>
              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="btn-secondary rounded-xl px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-primary rounded-xl px-5 py-2 text-sm font-medium"
                >
                  Save Changes
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>

      {/* Add Existing Media Picker Modal */}
      <AnimatePresence>
        {pickerOpen && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
            <div
              onClick={() => !busy && setPickerOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="glass-panel-gold relative z-10 flex max-h-[82vh] w-full max-w-2xl flex-col rounded-2xl p-6"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl text-cream">
                  Add Memories to {album.name}
                </h2>
                <button type="button" onClick={() => setPickerOpen(false)}>
                  <X className="h-4 w-4 text-stone-warm" />
                </button>
              </div>

              <div className="mt-4 flex-1 overflow-y-auto">
                {libraryItems.length === 0 ? (
                  <p className="py-12 text-center text-sm text-stone-warm">
                    All uploaded memories are already in this album, or upload new ones first.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                    {libraryItems.map((m) => {
                      const selected = selectedIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            setSelectedIds((prev) =>
                              prev.includes(m.id)
                                ? prev.filter((id) => id !== m.id)
                                : [...prev, m.id]
                            )
                          }
                          className={`relative aspect-square overflow-hidden rounded-xl border transition ${
                            selected
                              ? "border-gold ring-2 ring-gold/40"
                              : "border-cream/10 opacity-85 hover:opacity-100"
                          }`}
                        >
                          <img
                            src={m.thumbnailUrl}
                            alt={m.fileName}
                            className="h-full w-full object-cover"
                          />
                          {selected && (
                            <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-gold text-obsidian">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-cream/8 pt-4">
                <span className="text-xs text-stone-warm">
                  {selectedIds.length} selected
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPickerOpen(false)}
                    className="btn-secondary rounded-xl px-4 py-2 text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.length === 0 || busy}
                    onClick={addSelected}
                    className="btn-primary rounded-xl px-5 py-2 text-xs font-medium"
                  >
                    Add Selected
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <MediaLightbox
        items={items}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onIndexChange={setLightboxIndex}
        onItemUpdated={(updated) =>
          setItems((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
        }
        onItemDeleted={(id) => {
          setItems((prev) => prev.filter((m) => m.id !== id));
          setLightboxIndex(null);
        }}
        onRemoveFromAlbum={removeFromAlbum}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete album?"
        description={`"${album.name}" will be deleted. None of the photos or videos inside will be deleted from Google Drive.`}
        confirmLabel="Delete Album"
        destructive
        loading={busy}
        onConfirm={deleteAlbum}
        onCancel={() => !busy && setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
