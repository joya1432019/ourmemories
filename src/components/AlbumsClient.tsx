"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FolderHeart, Plus, X } from "lucide-react";
import type { AlbumSummary } from "@/types/api";

export function AlbumsClient({ initialAlbums }: { initialAlbums: AlbumSummary[] }) {
  const [albums, setAlbums] = useState(initialAlbums);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/albums", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to create album.");
      const created = data.item;
      setAlbums((prev) => [
        {
          id: created.id,
          name: created.name,
          description: created.description,
          coverMediaId: null,
          coverUrl: null,
          itemCount: 0,
          createdAt: created.createdAt,
          updatedAt: created.updatedAt,
        },
        ...prev,
      ]);
      setName("");
      setDescription("");
      setShowCreate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create album.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] uppercase tracking-[0.24em] text-gold">
            Curated Collections
          </p>
          <h1 className="mt-2 font-display text-4xl font-light tracking-wide text-cream sm:text-5xl">
            Albums
          </h1>
          <p className="mt-1.5 text-sm text-cream-muted">
            Organize trips, quiet evenings, and milestones. Deleting an album never removes its media.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="btn-primary inline-flex w-fit items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium"
        >
          <Plus className="h-4 w-4 text-gold-soft" />
          New Album
        </button>
      </div>

      {albums.length === 0 ? (
        <div className="glass-panel flex flex-col items-center justify-center rounded-3xl px-6 py-20 text-center">
          <FolderHeart className="h-9 w-9 text-gold/60" />
          <p className="mt-4 font-display text-2xl text-cream">No albums yet</p>
          <p className="mt-1.5 max-w-md text-sm text-cream-muted">
            Create your first album to group photos and videos together without moving them from Drive.
          </p>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="btn-primary mt-6 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium"
          >
            <Plus className="h-4 w-4" />
            Create First Album
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {albums.map((album, idx) => (
            <motion.div
              key={album.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: Math.min(idx * 0.04, 0.25) }}
            >
              <Link
                href={`/albums/${album.id}`}
                className="glass-panel group block overflow-hidden rounded-2xl transition hover:border-gold/40"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-burgundy-deep/35">
                  {album.coverUrl ? (
                    <img
                      src={album.coverUrl}
                      alt={album.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-velvet-elevated via-burgundy-deep/50 to-obsidian">
                      <FolderHeart className="h-10 w-10 text-gold/40" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                  <span className="absolute bottom-3 right-3 rounded-full border border-cream/15 bg-obsidian/65 px-2.5 py-0.5 text-[11px] text-cream-muted backdrop-blur">
                    {album.itemCount} {album.itemCount === 1 ? "memory" : "memories"}
                  </span>
                </div>
                <div className="p-5">
                  <h2 className="truncate font-display text-2xl font-normal text-cream transition group-hover:text-gold-soft">
                    {album.name}
                  </h2>
                  {album.description ? (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-cream-muted">
                      {album.description}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-stone-warm">Private shared collection</p>
                  )}
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      )}

      {/* Create Album Modal */}
      <AnimatePresence>
        {showCreate && (
          <div
            className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !creating && setShowCreate(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
            />
            <motion.form
              onSubmit={handleCreate}
              initial={{ opacity: 0, y: 40, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 36, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 380, damping: 34 }}
              className="glass-panel-gold pb-safe relative z-10 w-full max-w-md rounded-t-3xl p-6 shadow-2xl sm:rounded-3xl"
            >
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-cream/20 sm:hidden" />
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl text-cream">Create Album</h2>
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg p-1 text-stone-warm hover:text-cream"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {error && (
                <p className="mt-4 rounded-xl border border-rose-muted/35 bg-burgundy-deep/75 px-3 py-2 text-xs text-rose-soft">
                  {error}
                </p>
              )}

              <div className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="album-name"
                    className="mb-1.5 block text-[11px] uppercase tracking-[0.18em] text-cream-muted"
                  >
                    Album Name
                  </label>
                  <input
                    id="album-name"
                    type="text"
                    required
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Kyoto Autumn 2026"
                    className="input-editorial w-full rounded-xl px-4 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="album-desc"
                    className="mb-1.5 block text-[11px] uppercase tracking-[0.18em] text-cream-muted"
                  >
                    Description (optional)
                  </label>
                  <textarea
                    id="album-desc"
                    rows={3}
                    maxLength={500}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="A short note about these memories..."
                    className="input-editorial w-full rounded-xl px-4 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="btn-secondary rounded-xl px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !name.trim()}
                  className="btn-primary rounded-xl px-5 py-2 text-sm font-medium"
                >
                  {creating ? "Creating..." : "Create Album"}
                </button>
              </div>
            </motion.form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
