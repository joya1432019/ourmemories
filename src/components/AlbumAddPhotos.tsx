"use client";

import { useState } from "react";
import { Check, Play, Search } from "lucide-react";
import { errorMessage } from "@/lib/api-client";
import { cn, displayName, plural } from "@/lib/format";
import { useMediaActions } from "@/lib/use-media-actions";
import { useMediaList } from "@/lib/use-media-list";
import { Dialog, DialogActions } from "./Dialog";
import { ListEnd } from "./ListEnd";
import { useToast } from "./ToastProvider";

/** Picks from everything in the library that isn't in this album yet. */
export function AlbumAddPhotos({
  album,
  open,
  onClose,
  onAdded,
}: {
  album: { id: string; name: string };
  open: boolean;
  onClose: () => void;
  onAdded: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={`Add to ${album.name}`} className="h-[88dvh] sm:max-w-4xl">
      <Picker album={album} onClose={onClose} onAdded={onAdded} />
    </Dialog>
  );
}

function Picker({
  album,
  onClose,
  onAdded,
}: {
  album: { id: string; name: string };
  onClose: () => void;
  onAdded: () => void;
}) {
  const toast = useToast();
  const { addToAlbum } = useMediaActions();
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useMediaList(null, { excludeAlbumId: album.id, search: search.trim() });
  // Kept apart from the list, so a new search doesn't drop what was already picked.
  const [picked, setPicked] = useState<string[]>([]);

  const toggle = (id: string) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));

  const add = async () => {
    setBusy(true);
    try {
      await addToAlbum(album, picked);
      onAdded();
      onClose();
    } catch (err) {
      toast(errorMessage(err), "error");
      setBusy(false);
    }
  };

  return (
    <>
      <div className="relative mx-6 mb-4 mt-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
        <input
          type="search"
          className="field pl-10"
          aria-label="Search by name"
          placeholder="Search by name"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6">
        {list.status === "idle" && !list.error && list.items.length === 0 && (
          <p className="py-14 text-center text-ink-2">
            {search.trim() ? "Nothing matches that name." : "Everything in the library is already here."}
          </p>
        )}
        <div className="grid grid-cols-3 gap-1 sm:grid-cols-5">
          {list.items.map((item) => {
            const on = picked.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={on}
                aria-label={displayName(item.fileName)}
                onClick={() => toggle(item.id)}
                className="relative aspect-square overflow-hidden rounded-[2px] bg-ink/8 focus-visible:outline-offset-[-3px]"
              >
                <img
                  src={item.thumbnailUrl}
                  alt=""
                  loading="lazy"
                  className={cn("size-full object-cover transition-opacity", on && "opacity-55")}
                />
                {item.mediaType === "video" && (
                  <Play className="absolute bottom-2 left-2 size-4 fill-white text-white drop-shadow" />
                )}
                {on && (
                  <>
                    <span className="absolute inset-0 rounded-[2px] ring-3 ring-inset ring-champagne" />
                    <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-champagne text-canvas">
                      <Check className="size-4" strokeWidth={2.5} />
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </div>
        <ListEnd
          hasMore={list.hasMore}
          loading={list.status !== "idle"}
          error={list.error}
          onVisible={list.loadMore}
          onRetry={list.retry}
        />
      </div>
      <DialogActions>
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" disabled={busy || !picked.length} onClick={() => void add()}>
          {busy ? "Adding…" : picked.length ? `Add ${plural(picked.length, "memory", "memories")}` : "Choose some first"}
        </button>
      </DialogActions>
    </>
  );
}
