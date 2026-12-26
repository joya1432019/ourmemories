"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import {
  BookOpen,
  Clapperboard,
  FolderHeart,
  Heart,
  Image as ImageIcon,
  Keyboard,
  Play,
  Plus,
  Search,
  Settings,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type { AlbumSummary, MediaItem, MediaPage } from "@/types/api";
import { api, errorMessage } from "@/lib/api-client";
import { cn, displayName, plural } from "@/lib/format";
import { applyChange, useMediaChanges } from "@/lib/media-bus";
import { forgetViewed, readRecentlyViewed } from "@/lib/recently-viewed";
import { Dialog } from "./Dialog";
import { useMediaSurface } from "./MediaGrid";
import { useDates } from "./TimeZone";

interface Option {
  key: string;
  group: string;
  label: string;
  detail?: string;
  icon?: LucideIcon;
  imageUrl?: string | null;
  onImageError?: () => void;
  isVideo?: boolean;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onShowShortcuts,
}: {
  open: boolean;
  onClose: () => void;
  onShowShortcuts: () => void;
}) {
  // The viewer opens after the palette closes, so its items outlive the palette body.
  const [viewing, setViewing] = useState<MediaItem[]>([]);
  const surface = useMediaSurface({ items: viewing });

  useMediaChanges((change) => {
    setViewing((prev) => applyChange(prev, change));
    if (change.kind === "remove") forgetViewed(change.ids);
  });

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title="Search"
        hideTitle
        className="h-[88dvh] sm:mb-auto sm:mt-[9vh] sm:h-auto sm:max-h-[70dvh] sm:max-w-xl"
      >
        <PaletteBody
          onClose={onClose}
          onShowShortcuts={onShowShortcuts}
          onView={(items, item) => {
            setViewing(items);
            surface.open(item);
          }}
        />
      </Dialog>
      {surface.overlays}
    </>
  );
}

function PaletteBody({
  onClose,
  onShowShortcuts,
  onView,
}: {
  onClose: () => void;
  onShowShortcuts: () => void;
  onView: (items: MediaItem[], item: MediaItem) => void;
}) {
  const router = useRouter();
  const dates = useDates();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [albums, setAlbums] = useState<AlbumSummary[]>([]);
  const [recent, setRecent] = useState(readRecentlyViewed);
  const [found, setFound] = useState<{ term: string; items: MediaItem[]; error?: string }>({
    term: "",
    items: [],
  });
  const term = query.trim();
  const searching = term !== found.term;

  useEffect(() => {
    api<{ items: AlbumSummary[] }>("/api/albums")
      .then((data) => setAlbums(data.items))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!term) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<MediaPage>(`/api/media?${new URLSearchParams({ search: term, limit: "24" })}`, {
        signal: controller.signal,
      })
        .then((page) => setFound({ term, items: page.items }))
        .catch((err) => {
          if (!controller.signal.aborted) setFound({ term, items: [], error: errorMessage(err) });
        });
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term]);

  const go = (href: string) => () => router.push(href);
  const pages: Option[] = [
    { label: "Add memories", icon: Plus, run: go("/upload") },
    { label: "Photos", icon: ImageIcon, run: go("/gallery") },
    { label: "Videos", icon: Clapperboard, run: go("/videos") },
    { label: "Favorites", icon: Heart, run: go("/favorites") },
    { label: "Albums", icon: FolderHeart, run: go("/albums") },
    { label: "Our Story", icon: BookOpen, run: go("/timeline") },
    { label: "Trash", icon: Trash2, run: go("/trash") },
    { label: "Settings", icon: Settings, run: go("/settings") },
    { label: "Keyboard shortcuts", icon: Keyboard, run: onShowShortcuts },
  ].map((page) => ({ ...page, key: page.label, group: "Go to" }));

  const mediaOption = (group: string, items: MediaItem[]) => (item: MediaItem): Option => ({
    key: group + item.id,
    group,
    label: displayName(item.fileName),
    detail: dates.date(item.capturedAt ?? item.createdAt),
    imageUrl: item.thumbnailUrl,
    isVideo: item.mediaType === "video",
    run: () => onView(items, item),
  });

  const matches = (text: string) => text.toLowerCase().includes(term.toLowerCase());
  const photos = found.items.filter((m) => m.mediaType === "photo");
  const videos = found.items.filter((m) => m.mediaType === "video");
  const options: Option[] = term
    ? [
        ...albums.filter((a) => matches(`${a.name} ${a.description ?? ""}`)).map(
          (album): Option => ({
            key: album.id,
            group: "Albums",
            label: album.name,
            detail: plural(album.itemCount, "memory", "memories"),
            imageUrl: album.coverUrl,
            icon: FolderHeart,
            run: go(`/albums/${album.id}`),
          })
        ),
        ...photos.map(mediaOption("Photos", photos)),
        ...videos.map(mediaOption("Videos", videos)),
        ...pages.filter((p) => matches(p.label)),
      ]
    : [
        ...recent.map((item) => ({
          ...mediaOption("Recently viewed", recent)(item),
          // Gone since it was viewed, probably deleted on the other device.
          onImageError: () => {
            forgetViewed([item.id]);
            setRecent(readRecentlyViewed());
          },
        })),
        ...pages,
      ];

  const active = Math.min(cursor, options.length - 1);
  const choose = (option?: Option) => {
    if (!option) return;
    onClose();
    option.run();
  };

  return (
    <>
      <div className="flex items-center gap-3 px-5 shadow-[0_1px_0_var(--line)]">
        <Search className="size-5 shrink-0 text-ink-3" />
        <input
          data-autofocus
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={options[active] ? `${listId}-${active}` : undefined}
          aria-label="Search photos, videos and albums"
          placeholder="Search photos, videos and albums"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setCursor(0);
          }}
          onKeyDown={(e) => {
            const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
            if (step && options.length) {
              e.preventDefault();
              setCursor((active + step + options.length) % options.length);
            } else if (e.key === "Enter") {
              e.preventDefault();
              choose(options[active]);
            }
          }}
          className="h-15 min-w-0 flex-1 bg-transparent text-base placeholder:text-ink-3 focus-visible:outline-none"
        />
        <button type="button" className="btn -mr-2 text-ink-2 sm:hidden" onClick={onClose}>
          Cancel
        </button>
      </div>

      <div id={listId} role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto p-2.5">
        {options.map((option, i) => (
          <div key={option.key} role="presentation">
            {option.group !== options[i - 1]?.group && (
              <p className="px-3 pb-1 pt-3 text-sm text-ink-3">{option.group}</p>
            )}
            <button
              type="button"
              role="option"
              tabIndex={-1}
              id={`${listId}-${i}`}
              aria-selected={i === active}
              ref={(el) => {
                if (i === active) el?.scrollIntoView({ block: "nearest" });
              }}
              onPointerMove={() => i !== active && setCursor(i)}
              onClick={() => choose(option)}
              className={cn(
                "flex w-full items-center gap-3.5 rounded-lg px-3 py-2 text-left",
                i === active && "bg-ink/8"
              )}
            >
              {option.imageUrl ? (
                <span className="relative size-10 shrink-0 overflow-hidden rounded-[3px] bg-ink/8">
                  <img
                    src={option.imageUrl}
                    alt=""
                    className="size-full object-cover"
                    onError={option.onImageError}
                  />
                  {option.isVideo && (
                    <Play className="absolute inset-0 m-auto size-4 fill-white text-white drop-shadow" />
                  )}
                </span>
              ) : (
                option.icon && (
                  <span className="grid size-10 shrink-0 place-items-center text-ink-2">
                    <option.icon className="size-[1.15rem]" strokeWidth={1.6} />
                  </span>
                )
              )}
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              <span className="shrink-0 text-sm text-ink-3">{option.detail}</span>
            </button>
          </div>
        ))}
        {term && !searching && options.length === 0 && (
          <p role="status" className="px-3 py-10 text-center text-ink-2">
            {found.error ?? `Nothing matches “${term}”. Search looks at file and album names.`}
          </p>
        )}
        {term && searching && options.length === 0 && (
          <div className="skeleton m-3 h-10" aria-label="Searching" />
        )}
      </div>
    </>
  );
}
