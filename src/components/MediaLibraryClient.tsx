"use client";

import Link from "next/link";
import { useState } from "react";
import { Grid2x2, Grid3x3, LayoutDashboard, Search, SlidersHorizontal, X, type LucideIcon } from "lucide-react";
import type { AlbumSummary, MediaItem, MediaMonth, MediaPage } from "@/types/api";
import { cn, monthLabel, monthRange, plural } from "@/lib/format";
import { LAYOUTS, SORTS, SORT_LABELS, savePref, type Layout, type Sort } from "@/lib/prefs";
import { useMediaList } from "@/lib/use-media-list";
import { morphLayout } from "@/lib/view-transition";
import { Dialog } from "./Dialog";
import { EmptyState } from "./EmptyState";
import { ListEnd } from "./ListEnd";
import { GridSkeleton, MediaSections, useMediaSurface, type MediaSection } from "./MediaGrid";
import { useDates } from "./TimeZone";
import { VIDEO_GRID, VideoCard } from "./VideoCard";

export type LibraryKind = "photo" | "video" | "favorites";

const VIEWS: { kind: LibraryKind; href: string; label: string }[] = [
  { kind: "photo", href: "/gallery", label: "Photos" },
  { kind: "video", href: "/videos", label: "Videos" },
  { kind: "favorites", href: "/favorites", label: "Favorites" },
];
const LAYOUT_OPTIONS: Record<Layout, { label: string; icon: LucideIcon }> = {
  masonry: { label: "Masonry", icon: LayoutDashboard },
  grid: { label: "Grid", icon: Grid2x2 },
  compact: { label: "Compact", icon: Grid3x3 },
};

export function MediaLibraryClient({
  kind,
  initial,
  months,
  albums,
  initialLayout,
  initialSort,
  initialSearch,
}: {
  kind: LibraryKind;
  initial: MediaPage;
  months: MediaMonth[];
  albums: AlbumSummary[];
  initialLayout: Layout;
  initialSort: Sort;
  initialSearch: string;
}) {
  const dates = useDates();
  const [search, setSearch] = useState(initialSearch);
  const [albumId, setAlbumId] = useState("");
  const [month, setMonth] = useState("");
  const [sort, setSort] = useState(initialSort);
  const [layout, setLayout] = useState(initialLayout);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const list = useMediaList(initial, {
    type: kind === "favorites" ? undefined : kind,
    favorites: kind === "favorites" ? "true" : undefined,
    search: search.trim(),
    sort,
    albumId,
    ...(month && monthRange(month)),
  });
  // Un-favouriting from the favourites page takes the item off it.
  const items = kind === "favorites" ? list.items.filter((m) => m.isFavorite) : list.items;
  const surface = useMediaSurface({ items, onNearEnd: list.loadMore });

  const filtered = Boolean(search.trim() || albumId || month);
  const clearFilters = () => {
    setSearch("");
    setAlbumId("");
    setMonth("");
  };
  const total = list.total - (list.items.length - items.length);

  const chooseLayout = (next: Layout) => {
    if (next === layout) return;
    savePref("layout", next);
    morphLayout(() => setLayout(next));
  };

  const albumSelect = (
    <select aria-label="Album" className="field" value={albumId} onChange={(e) => setAlbumId(e.target.value)}>
      <option value="">All albums</option>
      {albums.map((album) => (
        <option key={album.id} value={album.id}>
          {album.name}
        </option>
      ))}
    </select>
  );
  const monthSelect = (
    <select aria-label="Month" className="field" value={month} onChange={(e) => setMonth(e.target.value)}>
      <option value="">Any time</option>
      {months.map((m) => (
        <option key={m.month} value={m.month}>
          {monthLabel(m.month)}
        </option>
      ))}
    </select>
  );
  const sortSelect = (
    <select
      aria-label="Sort by"
      className="field"
      value={sort}
      onChange={(e) => {
        setSort(e.target.value as Sort);
        savePref("sort", e.target.value);
      }}
    >
      {SORTS.map((option) => (
        <option key={option} value={option}>
          {SORT_LABELS[option]}
        </option>
      ))}
    </select>
  );
  const layoutSwitch = kind !== "video" && (
    <div role="group" aria-label="Layout" className="flex">
      {LAYOUTS.map((option) => {
        const { label, icon: Icon } = LAYOUT_OPTIONS[option];
        return (
          <button
            key={option}
            type="button"
            className="icon-btn"
            aria-label={label}
            title={label}
            aria-pressed={layout === option}
            onClick={() => chooseLayout(option)}
          >
            <Icon className="size-[1.15rem]" strokeWidth={1.7} />
          </button>
        );
      })}
    </div>
  );
  const selectButton = (
    <button
      type="button"
      className="btn btn-quiet"
      onClick={surface.selection.selecting ? surface.selection.stop : surface.selection.start}
      disabled={items.length === 0}
    >
      {surface.selection.selecting ? "Done" : "Select"}
    </button>
  );

  const sections = groupByMonth(items, sort, dates.day);

  return (
    <div className="page">
      <header>
        <nav aria-label="Library" className="t-title flex flex-wrap gap-x-5 sm:gap-x-7">
          {VIEWS.map((view) =>
            view.kind === kind ? (
              <h1 key={view.kind}>{view.label}</h1>
            ) : (
              <Link key={view.kind} href={view.href} className="text-ink-3/70 transition-colors hover:text-ink">
                {view.label}
              </Link>
            )
          )}
        </nav>
        <div className="mt-6 flex items-center gap-2 lg:mt-8">
          <div className="relative min-w-0 flex-1 lg:max-w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
            <input
              type="search"
              className="field pl-10 [&::-webkit-search-cancel-button]:hidden"
              aria-label="Search by name"
              placeholder="Search by name"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="hidden gap-2 lg:flex [&>select]:w-40">
            {albumSelect}
            {monthSelect}
            {sortSelect}
          </div>
          <button
            type="button"
            className="btn btn-quiet px-3 lg:hidden"
            aria-label="Filter and sort"
            onClick={() => setFiltersOpen(true)}
          >
            <SlidersHorizontal className={cn("size-[1.15rem]", (albumId || month) && "text-champagne")} />
          </button>
          <div className="ml-auto hidden lg:block">{layoutSwitch}</div>
          {selectButton}
        </div>
        <p className="mb-7 mt-4 flex min-h-6 items-center gap-3 text-sm text-ink-3" aria-live="polite">
          {list.status === "loading"
            ? "Looking…"
            : kind === "photo"
              ? plural(total, "photo")
              : kind === "video"
                ? plural(total, "video")
                : plural(total, "favorite")}
          {filtered && (
            <button type="button" className="inline-flex items-center gap-1 text-ink-2 hover:text-ink" onClick={clearFilters}>
              <X className="size-3.5" />
              Clear filters
            </button>
          )}
        </p>
      </header>

      {list.status === "loading" ? (
        <GridSkeleton video={kind === "video"} />
      ) : items.length === 0 && !list.error ? (
        <LibraryEmpty kind={kind} filtered={filtered} onClear={clearFilters} />
      ) : kind === "video" ? (
        <div className={VIDEO_GRID}>
          {items.map((item) => (
            <VideoCard key={item.id} item={item} tile={surface.tile(item)} />
          ))}
        </div>
      ) : (
        <MediaSections sections={sections} layout={layout} renderTile={surface.tile} />
      )}

      <ListEnd
        hasMore={list.hasMore}
        loading={list.status !== "idle"}
        error={list.error}
        onVisible={list.loadMore}
        onRetry={list.retry}
      />

      <Dialog open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filter and sort">
        <div className="space-y-4 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4">
          {albumSelect}
          {monthSelect}
          {sortSelect}
          <div className="flex items-center justify-between">
            {layoutSwitch || <span />}
            <button type="button" className="btn btn-primary" onClick={() => setFiltersOpen(false)}>
              Show {plural(total, "result")}
            </button>
          </div>
        </div>
      </Dialog>
      {surface.overlays}
    </div>
  );
}

function LibraryEmpty({
  kind,
  filtered,
  onClear,
}: {
  kind: LibraryKind;
  filtered: boolean;
  onClear: () => void;
}) {
  if (filtered) {
    return (
      <EmptyState
        title="Nothing here matches"
        action={
          <button type="button" className="btn btn-quiet" onClick={onClear}>
            Clear filters
          </button>
        }
      >
        Try another name, album or month.
      </EmptyState>
    );
  }
  if (kind === "favorites") {
    return (
      <EmptyState
        title="Keep the best ones close"
        action={
          <Link href="/gallery" className="btn btn-primary">
            Browse photos
          </Link>
        }
      >
        Tap the heart on any photo or video and it will wait for you here. Favorites are yours alone.
      </EmptyState>
    );
  }
  return (
    <EmptyState
      title={kind === "photo" ? "No photos yet" : "No videos yet"}
      action={
        <Link href="/upload" className="btn btn-primary">
          Add {kind === "photo" ? "photos" : "videos"}
        </Link>
      }
    >
      Whatever either of you adds will show up here for both.
    </EmptyState>
  );
}

function groupByMonth(items: MediaItem[], sort: Sort, dayOf: (iso: string) => string): MediaSection[] {
  if (sort === "name_asc" || sort === "size_desc") return [{ key: "all", items }];
  const sections: MediaSection[] = [];
  for (const item of items) {
    const month = dayOf(sort === "newest" ? item.createdAt : (item.capturedAt ?? item.createdAt)).slice(0, 7);
    if (sections.at(-1)?.key !== month) {
      sections.push({
        key: month,
        heading: <h2 className="t-heading mb-4">{monthLabel(month)}</h2>,
        items: [],
      });
    }
    sections.at(-1)!.items.push(item);
  }
  return sections;
}
