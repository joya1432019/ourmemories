"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  Download,
  Film,
  Images,
  Play,
  Search,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import type { AlbumSummary, MediaItem } from "@/types/api";
import { formatBytes, formatDate, formatDuration } from "@/lib/format";
import { ConfirmDialog } from "./ConfirmDialog";
import { MediaLightbox } from "./MediaLightbox";

interface MediaLibraryClientProps {
  mediaType: "photo" | "video";
  title: string;
  subtitle: string;
  initialItems: MediaItem[];
  initialTotal: number;
  initialHasMore: boolean;
  albums: AlbumSummary[];
}

export function MediaLibraryClient({
  mediaType,
  title,
  subtitle,
  initialItems,
  initialTotal,
  initialHasMore,
  albums,
}: MediaLibraryClientProps) {
  const [items, setItems] = useState<MediaItem[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest" | "name_asc" | "size_desc">("newest");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [albumId, setAlbumId] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MediaItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchList = useCallback(
    async (opts: {
      pageNum: number;
      append: boolean;
      searchVal: string;
      sortVal: string;
      favVal: boolean;
      albumVal: string;
    }) => {
      if (opts.append) setLoadingMore(true);
      else setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          type: mediaType,
          page: String(opts.pageNum),
          limit: "24",
          sort: opts.sortVal,
        });
        if (opts.searchVal.trim()) params.set("search", opts.searchVal.trim());
        if (opts.favVal) params.set("favorites", "true");
        if (opts.albumVal) params.set("albumId", opts.albumVal);

        const res = await fetch(`/api/media?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load media.");
        setItems((prev) => (opts.append ? [...prev, ...data.items] : data.items));
        setTotal(data.total);
        setHasMore(Boolean(data.hasMore));
        setPage(opts.pageNum);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load media.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [mediaType]
  );

  // Debounced filter/search reload
  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchList({
        pageNum: 1,
        append: false,
        searchVal: search,
        sortVal: sort,
        favVal: favoritesOnly,
        albumVal: albumId,
      });
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, sort, favoritesOnly, albumId]);

  const toggleFavorite = async (e: React.MouseEvent, item: MediaItem) => {
    e.stopPropagation();
    try {
      const res = await fetch(`/api/media/${item.id}/favorite`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) return;
      setItems((prev) =>
        prev
          .map((m) =>
            m.id === item.id ? { ...m, isFavorite: Boolean(data.isFavorite) } : m
          )
          .filter((m) => !(favoritesOnly && !m.isFavorite))
      );
    } catch {
      // Ignore transient UI toggle failure
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/media/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Delete failed.");
      setItems((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      setTotal((prev) => Math.max(0, prev - 1));
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete item.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] uppercase tracking-[0.24em] text-gold">
            {mediaType === "photo" ? "Still Archive" : "Motion Archive"}
          </p>
          <h1 className="mt-2 font-display text-4xl font-light tracking-wide text-cream sm:text-5xl">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-cream-muted">
            {subtitle} · <span className="text-cream">{total}</span>{" "}
            {total === 1 ? "item" : "items"}
          </p>
        </div>

        <Link
          href="/upload"
          className="btn-primary inline-flex w-fit items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium"
        >
          <Upload className="h-4 w-4 text-gold-soft" />
          Upload {mediaType === "photo" ? "Photos" : "Videos"}
        </Link>
      </div>

      {/* Filter Toolbar */}
      <div className="glass-panel flex flex-col gap-3 rounded-2xl p-3.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-warm" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${mediaType === "photo" ? "photos" : "videos"} by file name...`}
            className="input-editorial w-full rounded-xl py-2.5 pl-10 pr-4 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sort}
            onChange={(e) =>
              setSort(e.target.value as "newest" | "oldest" | "name_asc" | "size_desc")
            }
            aria-label="Sort media"
            className="input-editorial rounded-xl px-3 py-2.5 text-xs"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name_asc">Name A–Z</option>
            <option value="size_desc">Largest first</option>
          </select>

          {albums.length > 0 && (
            <select
              value={albumId}
              onChange={(e) => setAlbumId(e.target.value)}
              aria-label="Filter by album"
              className="input-editorial max-w-[170px] rounded-xl px-3 py-2.5 text-xs"
            >
              <option value="">All albums</option>
              {albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition ${
              favoritesOnly
                ? "border-gold/45 bg-gold/15 text-gold"
                : "border-cream/10 bg-cream/5 text-cream-muted hover:text-cream"
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${favoritesOnly ? "fill-gold" : ""}`} />
            Favorites
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-muted/35 bg-burgundy-deep/65 px-4 py-3 text-xs text-rose-soft">
          {error}
        </div>
      )}

      {/* Grid / Empty State */}
      {loading && items.length === 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className={`${
                mediaType === "video" ? "aspect-video" : "aspect-[4/5]"
              } animate-pulse rounded-2xl border border-cream/6 bg-velvet`}
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="glass-panel flex flex-col items-center justify-center rounded-3xl px-6 py-20 text-center">
          {mediaType === "photo" ? (
            <Images className="h-9 w-9 text-gold/60" />
          ) : (
            <Film className="h-9 w-9 text-gold/60" />
          )}
          <p className="mt-4 font-display text-2xl text-cream">
            {search || favoritesOnly || albumId
              ? "No matching memories found"
              : `No ${mediaType}s uploaded yet`}
          </p>
          <p className="mt-1.5 text-sm text-cream-muted">
            {search || favoritesOnly || albumId
              ? "Try clearing your search or filter selections."
              : `Upload your first ${mediaType} to preserve it privately in Google Drive.`}
          </p>
          {!search && !favoritesOnly && !albumId && (
            <Link
              href="/upload"
              className="btn-primary mt-6 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium"
            >
              <Upload className="h-4 w-4" />
              Go to Upload Manager
            </Link>
          )}
        </div>
      ) : mediaType === "photo" ? (
        /* Responsive Photo Masonry Grid */
        <div className="columns-2 gap-3.5 space-y-3.5 sm:columns-3 lg:columns-4">
          {items.map((item, idx) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: Math.min(idx * 0.025, 0.3) }}
              onClick={() => setLightboxIndex(idx)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setLightboxIndex(idx);
                }
              }}
              className="group relative cursor-pointer break-inside-avoid overflow-hidden rounded-2xl border border-cream/8 bg-velvet transition hover:border-gold/40"
            >
              <img
                src={item.thumbnailUrl}
                alt={item.fileName}
                loading="lazy"
                className="block w-full object-cover transition duration-500 group-hover:scale-[1.03]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/25 opacity-0 transition duration-300 group-hover:opacity-100" />

              {/* Hover Quick Actions */}
              <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5 opacity-90 transition group-hover:opacity-100 sm:opacity-0">
                <button
                  type="button"
                  onClick={(e) => toggleFavorite(e, item)}
                  aria-label="Toggle favorite"
                  className={`rounded-full p-2 backdrop-blur-md transition ${
                    item.isFavorite
                      ? "bg-black/65 text-gold"
                      : "bg-black/55 text-cream-muted hover:text-cream"
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${item.isFavorite ? "fill-gold" : ""}`} />
                </button>
                <a
                  href={item.downloadUrl}
                  onClick={(e) => e.stopPropagation()}
                  aria-label="Download original"
                  className="rounded-full bg-black/55 p-2 text-cream-muted backdrop-blur-md transition hover:text-cream"
                >
                  <Download className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteTarget(item);
                  }}
                  aria-label="Move to Trash"
                  className="rounded-full bg-black/55 p-2 text-rose-soft backdrop-blur-md transition hover:bg-burgundy"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Favorite corner indicator when not hovered */}
              {item.isFavorite && (
                <Star className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 fill-gold text-gold drop-shadow" />
              )}

              <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3 opacity-0 transition duration-300 group-hover:opacity-100">
                <p className="truncate text-xs font-medium text-cream">
                  {item.fileName}
                </p>
                <p className="mt-0.5 text-[10px] text-cream-muted/85">
                  {formatDate(item.capturedAt || item.createdAt)} ·{" "}
                  {item.uploadedBy.displayName}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      ) : (
        /* Cinematic Video Library Grid */
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, idx) => (
            <motion.article
              key={item.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.38, delay: Math.min(idx * 0.04, 0.3) }}
              className="glass-panel group overflow-hidden rounded-2xl transition hover:border-gold/35"
            >
              <button
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className="relative block aspect-video w-full overflow-hidden bg-black text-left"
              >
                <img
                  src={item.thumbnailUrl}
                  alt={item.fileName}
                  loading="lazy"
                  className="h-full w-full object-cover opacity-90 transition duration-500 group-hover:scale-105 group-hover:opacity-100"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                <span className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-gold/45 bg-obsidian/65 text-cream backdrop-blur-md transition duration-300 group-hover:scale-110 group-hover:border-gold">
                  <Play className="ml-0.5 h-5 w-5 fill-cream" />
                </span>
                {item.durationSeconds ? (
                  <span className="absolute bottom-2.5 right-2.5 rounded-md bg-black/75 px-2 py-0.5 font-mono text-[11px] text-cream backdrop-blur">
                    {formatDuration(item.durationSeconds)}
                  </span>
                ) : null}
                {item.isFavorite && (
                  <Star className="absolute left-3 top-3 h-4 w-4 fill-gold text-gold" />
                )}
              </button>

              <div className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="block max-w-full truncate text-left font-display text-lg text-cream transition hover:text-gold-soft"
                  >
                    {item.fileName}
                  </button>
                  <p className="mt-1 text-xs text-stone-warm">
                    {formatBytes(item.fileSize)} ·{" "}
                    {formatDate(item.capturedAt || item.createdAt)} ·{" "}
                    {item.uploadedBy.displayName}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => toggleFavorite(e, item)}
                    aria-label="Toggle favorite"
                    className="rounded-lg p-1.5 text-stone-warm transition hover:bg-cream/6 hover:text-gold"
                  >
                    <Star
                      className={`h-4 w-4 ${item.isFavorite ? "fill-gold text-gold" : ""}`}
                    />
                  </button>
                  <a
                    href={item.downloadUrl}
                    aria-label="Download original video"
                    className="rounded-lg p-1.5 text-stone-warm transition hover:bg-cream/6 hover:text-cream"
                  >
                    <Download className="h-4 w-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    aria-label="Move video to Trash"
                    className="rounded-lg p-1.5 text-stone-warm transition hover:bg-burgundy/60 hover:text-rose-soft"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      )}

      {/* Load More Pagination */}
      {hasMore && (
        <div className="flex justify-center pt-4">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() =>
              void fetchList({
                pageNum: page + 1,
                append: true,
                searchVal: search,
                sortVal: sort,
                favVal: favoritesOnly,
                albumVal: albumId,
              })
            }
            className="btn-secondary rounded-full px-8 py-2.5 text-sm font-medium"
          >
            {loadingMore ? "Loading..." : "Load More Memories"}
          </button>
        </div>
      )}

      <MediaLightbox
        items={items}
        activeIndex={lightboxIndex}
        albums={albums}
        onClose={() => setLightboxIndex(null)}
        onIndexChange={setLightboxIndex}
        onItemUpdated={(updated) =>
          setItems((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
        }
        onItemDeleted={(id) => {
          setItems((prev) => {
            const next = prev.filter((m) => m.id !== id);
            if (next.length === 0) setLightboxIndex(null);
            else if (lightboxIndex !== null && lightboxIndex >= next.length) {
              setLightboxIndex(next.length - 1);
            }
            return next;
          });
          setTotal((prev) => Math.max(0, prev - 1));
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Move to Google Drive Trash?"
        description={`"${deleteTarget?.fileName ?? "This item"}" will be moved to Google Drive Trash, where it remains recoverable for 30 days.`}
        confirmLabel="Move to Trash"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}
