"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUp,
  Check,
  CheckSquare,
  Download,
  Film,
  FolderPlus,
  Grid2X2,
  Grid3X3,
  Images,
  LayoutGrid,
  Play,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { AlbumSummary, MediaItem } from "@/types/api";
import { formatBytes, formatDate, formatDuration } from "@/lib/format";
import { ConfirmDialog } from "./ConfirmDialog";
import { MediaLightbox } from "./MediaLightbox";
import { useToast } from "./ToastProvider";

interface MediaLibraryClientProps {
  mediaType: "photo" | "video";
  title: string;
  subtitle: string;
  initialItems: MediaItem[];
  initialTotal: number;
  initialHasMore: boolean;
  albums: AlbumSummary[];
  initialSearch?: string;
}

export function MediaLibraryClient({
  mediaType,
  title,
  subtitle,
  initialItems,
  initialTotal,
  initialHasMore,
  albums,
  initialSearch = "",
}: MediaLibraryClientProps) {
  const { toast } = useToast();
  const [items, setItems] = useState<MediaItem[]>(initialItems);
  const [total, setTotal] = useState(initialTotal);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(initialSearch);
  const [sort, setSort] = useState<"newest" | "oldest" | "name_asc" | "size_desc">("newest");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [albumId, setAlbumId] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MediaItem | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkAlbumOpen, setBulkAlbumOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Mobile-first view controls
  const [layoutMode, setLayoutMode] = useState<"masonry" | "grid">("masonry");
  const [compactCols, setCompactCols] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showTopBtn, setShowTopBtn] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowTopBtn(window.scrollY > 520);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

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

  // Skip redundant initial fetch when no filters active
  const [hasInteracted, setHasInteracted] = useState(Boolean(initialSearch));
  useEffect(() => {
    if (!hasInteracted) return;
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
  }, [search, sort, favoritesOnly, albumId, hasInteracted]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds([]);
    setBulkAlbumOpen(false);
  };

  const toggleFavorite = async (e: React.MouseEvent, item: MediaItem) => {
    e.stopPropagation();
    const optimistic = !item.isFavorite;
    setItems((prev) =>
      prev
        .map((m) => (m.id === item.id ? { ...m, isFavorite: optimistic } : m))
        .filter((m) => !(favoritesOnly && !m.isFavorite))
    );
    try {
      const res = await fetch(`/api/media/${item.id}/favorite`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error();
      setItems((prev) =>
        prev.map((m) =>
          m.id === item.id ? { ...m, isFavorite: Boolean(data.isFavorite) } : m
        )
      );
      toast(data.isFavorite ? "Added to favorites" : "Removed from favorites");
    } catch {
      setItems((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, isFavorite: !optimistic } : m))
      );
      toast("Unable to update favorite", "error");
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
      toast("Moved to Trash (recoverable for 30 days)", "info");
      setDeleteTarget(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to delete item.", "error");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const confirmBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setDeleting(true);
    let removed = 0;
    const removedIds: string[] = [];
    for (const id of selectedIds) {
      const res = await fetch(`/api/media/${id}`, { method: "DELETE" }).catch(() => null);
      if (res?.ok) {
        removed++;
        removedIds.push(id);
      }
    }
    setItems((prev) => prev.filter((m) => !removedIds.includes(m.id)));
    setTotal((prev) => Math.max(0, prev - removed));
    toast(`Moved ${removed} item(s) to Trash`, "info");
    setDeleting(false);
    setBulkDeleteOpen(false);
    exitSelectMode();
  };

  const bulkAddToAlbum = async (targetAlbumId: string, albumName: string) => {
    if (selectedIds.length === 0) return;
    try {
      const res = await fetch(`/api/albums/${targetAlbumId}/media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaIds: selectedIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to add to album");
      toast(`Added ${selectedIds.length} item(s) to "${albumName}"`);
      exitSelectMode();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to add to album", "error");
    }
  };

  const photoGridClass =
    layoutMode === "masonry"
      ? compactCols
        ? "columns-3 gap-2 space-y-2 sm:columns-4 lg:columns-5"
        : "columns-2 gap-3 space-y-3 sm:columns-3 lg:columns-4"
      : compactCols
      ? "grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5"
      : "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4";

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] uppercase tracking-[0.24em] text-gold">
            {mediaType === "photo" ? "Still Archive" : "Motion Archive"}
          </p>
          <h1 className="mt-2 font-display text-4xl font-light tracking-wide text-cream sm:text-5xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-cream-muted">
            {subtitle} · <span className="tabular-nums text-cream">{total}</span>{" "}
            {total === 1 ? "item" : "items"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
              className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2.5 text-xs font-medium transition active:scale-95 ${
                selectMode
                  ? "border-gold/50 bg-gold/15 text-gold-soft"
                  : "border-cream/12 bg-cream/[0.04] text-cream-muted hover:text-cream"
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              {selectMode ? "Done" : "Select"}
            </button>
          )}
          <Link
            href="/upload"
            className="btn-primary hidden items-center gap-2 rounded-full px-5 py-2.5 text-xs font-medium sm:inline-flex"
          >
            <Upload className="h-4 w-4 text-gold-soft" />
            Upload {mediaType === "photo" ? "Photos" : "Videos"}
          </Link>
        </div>
      </div>

      {/* Sticky Glass Filter Toolbar */}
      <div className="glass-panel sticky top-[61px] z-20 flex flex-col gap-2.5 rounded-2xl p-3 sm:flex-row sm:items-center lg:top-4">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-warm" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setHasInteracted(true);
              setSearch(e.target.value);
            }}
            placeholder={`Search ${mediaType === "photo" ? "photos" : "videos"}...`}
            className="input-editorial w-full rounded-xl py-2 pl-10 pr-4 text-sm"
          />
        </div>

        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0">
          <select
            value={sort}
            onChange={(e) => {
              setHasInteracted(true);
              setSort(e.target.value as "newest" | "oldest" | "name_asc" | "size_desc");
            }}
            aria-label="Sort media"
            className="input-editorial shrink-0 rounded-xl px-3 py-2 text-xs"
          >
            <option value="newest">Newest</option>
            <option value="oldest">Oldest</option>
            <option value="name_asc">Name A–Z</option>
            <option value="size_desc">Largest</option>
          </select>

          {albums.length > 0 && (
            <select
              value={albumId}
              onChange={(e) => {
                setHasInteracted(true);
                setAlbumId(e.target.value);
              }}
              aria-label="Filter by album"
              className="input-editorial max-w-[155px] shrink-0 rounded-xl px-3 py-2 text-xs"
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
            onClick={() => {
              setHasInteracted(true);
              setFavoritesOnly((v) => !v);
            }}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition active:scale-95 ${
              favoritesOnly
                ? "border-gold/45 bg-gold/15 text-gold"
                : "border-cream/10 bg-cream/[0.04] text-cream-muted hover:text-cream"
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${favoritesOnly ? "fill-gold" : ""}`} />
            Favorites
          </button>

          {mediaType === "photo" && (
            <>
              <button
                type="button"
                onClick={() =>
                  setLayoutMode((m) => (m === "masonry" ? "grid" : "masonry"))
                }
                title={layoutMode === "masonry" ? "Square grid" : "Masonry layout"}
                className="shrink-0 rounded-xl border border-cream/10 bg-cream/[0.04] p-2 text-cream-muted transition hover:text-cream"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCompactCols((c) => !c)}
                title={compactCols ? "Larger thumbnails" : "Compact grid"}
                className="shrink-0 rounded-xl border border-cream/10 bg-cream/[0.04] p-2 text-cream-muted transition hover:text-cream"
              >
                {compactCols ? (
                  <Grid2X2 className="h-3.5 w-3.5" />
                ) : (
                  <Grid3X3 className="h-3.5 w-3.5" />
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-muted/35 bg-burgundy-deep/65 px-4 py-3 text-xs text-rose-soft">
          {error}
        </div>
      )}

      {/* Grid / Loading / Empty */}
      {loading && items.length === 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className={`${
                mediaType === "video" ? "aspect-video" : "aspect-[4/5]"
              } skeleton-shimmer rounded-2xl border border-cream/6`}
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
              <Upload className="h-4 w-4 text-gold-soft" />
              Go to Upload Manager
            </Link>
          )}
        </div>
      ) : mediaType === "photo" ? (
        <div className={photoGridClass}>
          {items.map((item, idx) => {
            const isSelected = selectedIds.includes(item.id);
            return (
              <motion.div
                key={item.id}
                layout="position"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(idx * 0.018, 0.24) }}
                whileTap={{ scale: 0.97 }}
                onClick={() =>
                  selectMode ? toggleSelect(item.id) : setLightboxIndex(idx)
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    if (selectMode) toggleSelect(item.id);
                    else setLightboxIndex(idx);
                  }
                }}
                className={`group relative cursor-pointer break-inside-avoid overflow-hidden rounded-2xl border bg-velvet transition ${
                  layoutMode === "grid" ? "aspect-square" : ""
                } ${
                  isSelected
                    ? "border-gold ring-2 ring-gold/45"
                    : "border-cream/8 hover:border-gold/40"
                }`}
              >
                <img
                  src={item.thumbnailUrl}
                  alt={item.fileName}
                  loading="lazy"
                  className={`block w-full object-cover transition duration-500 ${
                    layoutMode === "grid" ? "h-full" : ""
                  } ${
                    isSelected
                      ? "scale-95 rounded-xl"
                      : "group-hover:scale-[1.035]"
                  }`}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/25 opacity-0 transition duration-300 group-hover:opacity-100" />

                {/* Bulk Selection Ring */}
                {selectMode ? (
                  <span
                    className={`absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full border transition ${
                      isSelected
                        ? "border-gold bg-gold text-obsidian shadow-lg"
                        : "border-cream/55 bg-black/50 backdrop-blur"
                    }`}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                  </span>
                ) : (
                  <div className="absolute right-2 top-2 flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={(e) => void toggleFavorite(e, item)}
                      aria-label="Toggle favorite"
                      className={`rounded-full p-1.5 backdrop-blur-md transition ${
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
                      className="rounded-full bg-black/55 p-1.5 text-cream-muted backdrop-blur-md transition hover:text-cream"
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
                      className="rounded-full bg-black/55 p-1.5 text-rose-soft backdrop-blur-md transition hover:bg-burgundy"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {item.isFavorite && !selectMode && (
                  <Star className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 fill-gold text-gold drop-shadow" />
                )}

                {!compactCols && !selectMode && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden p-3 opacity-0 transition duration-300 group-hover:opacity-100 sm:block">
                    <p className="truncate text-xs font-medium text-cream">
                      {item.fileName}
                    </p>
                    <p className="mt-0.5 text-[10px] text-cream-muted/85">
                      {formatDate(item.capturedAt || item.createdAt)} ·{" "}
                      {item.uploadedBy.displayName}
                    </p>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, idx) => {
            const isSelected = selectedIds.includes(item.id);
            return (
              <motion.article
                key={item.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.32, delay: Math.min(idx * 0.03, 0.25) }}
                className={`glass-panel group overflow-hidden rounded-2xl transition ${
                  isSelected
                    ? "border-gold ring-2 ring-gold/40"
                    : "hover:border-gold/38"
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    selectMode ? toggleSelect(item.id) : setLightboxIndex(idx)
                  }
                  className="relative block aspect-video w-full overflow-hidden bg-black text-left"
                >
                  <img
                    src={item.thumbnailUrl}
                    alt={item.fileName}
                    loading="lazy"
                    className="h-full w-full object-cover opacity-90 transition duration-500 group-hover:scale-105 group-hover:opacity-100"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  {!selectMode && (
                    <span className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-gold/50 bg-obsidian/65 text-cream backdrop-blur-md transition duration-300 group-hover:scale-110 group-hover:border-gold">
                      <Play className="ml-0.5 h-5 w-5 fill-cream" />
                    </span>
                  )}
                  {selectMode && (
                    <span
                      className={`absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full border ${
                        isSelected
                          ? "border-gold bg-gold text-obsidian"
                          : "border-cream/55 bg-black/50 backdrop-blur"
                      }`}
                    >
                      {isSelected && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                    </span>
                  )}
                  {item.durationSeconds ? (
                    <span className="absolute bottom-2.5 right-2.5 rounded-md bg-black/75 px-2 py-0.5 font-mono text-[11px] tabular-nums text-cream backdrop-blur">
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
                      onClick={() =>
                        selectMode ? toggleSelect(item.id) : setLightboxIndex(idx)
                      }
                      className="block max-w-full truncate text-left font-display text-lg text-cream transition hover:text-gold-soft"
                    >
                      {item.fileName}
                    </button>
                    <p className="mt-0.5 text-xs text-stone-warm tabular-nums">
                      {formatBytes(item.fileSize)} ·{" "}
                      {formatDate(item.capturedAt || item.createdAt)} ·{" "}
                      {item.uploadedBy.displayName}
                    </p>
                  </div>

                  {!selectMode && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => void toggleFavorite(e, item)}
                        aria-label="Toggle favorite"
                        className="rounded-lg p-1.5 text-stone-warm transition hover:bg-cream/6 hover:text-gold"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            item.isFavorite ? "fill-gold text-gold" : ""
                          }`}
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
                  )}
                </div>
              </motion.article>
            );
          })}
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

      {/* Floating Bulk Action Bar */}
      <AnimatePresence>
        {selectMode && selectedIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.95 }}
            className="glass-panel-gold fixed inset-x-4 bottom-24 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl px-4 py-3 shadow-2xl lg:bottom-6"
          >
            <span className="text-xs font-medium text-cream tabular-nums">
              {selectedIds.length} selected
            </span>

            <div className="relative flex items-center gap-2">
              {albums.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => setBulkAlbumOpen((v) => !v)}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs"
                  >
                    <FolderPlus className="h-3.5 w-3.5 text-gold" />
                    Album
                  </button>
                  {bulkAlbumOpen && (
                    <div className="glass-panel-gold absolute bottom-11 right-0 w-52 rounded-2xl p-2 shadow-2xl">
                      {albums.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => void bulkAddToAlbum(a.id, a.name)}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs text-cream-muted hover:bg-cream/8 hover:text-cream"
                        >
                          <span className="truncate">{a.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-muted/40 bg-burgundy px-3 py-1.5 text-xs text-cream hover:bg-burgundy-glow"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Trash
              </button>
              <button
                type="button"
                onClick={exitSelectMode}
                aria-label="Cancel selection"
                className="rounded-lg p-1 text-stone-warm hover:text-cream"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Scroll-to-Top Pill */}
      <AnimatePresence>
        {showTopBtn && !selectMode && (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            aria-label="Scroll to top"
            className="glass-panel-gold fixed bottom-24 right-4 z-30 flex h-10 w-10 items-center justify-center rounded-full text-gold-soft shadow-xl transition hover:scale-105 lg:bottom-6 lg:right-6"
          >
            <ArrowUp className="h-4 w-4" />
          </motion.button>
        )}
      </AnimatePresence>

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

      <ConfirmDialog
        open={bulkDeleteOpen}
        title={`Move ${selectedIds.length} items to Trash?`}
        description="Selected items will be moved to Google Drive Trash and stay recoverable for 30 days inside Trash."
        confirmLabel="Move All to Trash"
        destructive
        loading={deleting}
        onConfirm={confirmBulkDelete}
        onCancel={() => !deleting && setBulkDeleteOpen(false)}
      />
    </div>
  );
}
