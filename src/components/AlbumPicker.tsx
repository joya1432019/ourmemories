"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import type { AlbumSummary } from "@/types/api";
import { api, errorMessage } from "@/lib/api-client";
import { plural } from "@/lib/format";
import { useMediaActions } from "@/lib/use-media-actions";
import { Dialog } from "./Dialog";
import { useToast } from "./ToastProvider";

/** Adds the given memories to an existing album, or to a new one named on the spot. */
export function AlbumPicker({
  mediaIds,
  onClose,
  onAdded,
}: {
  /** null keeps the dialog closed. */
  mediaIds: string[] | null;
  onClose: () => void;
  onAdded?: () => void;
}) {
  return (
    <Dialog
      open={mediaIds !== null}
      onClose={onClose}
      title={mediaIds && mediaIds.length > 1 ? `Add ${mediaIds.length} to an album` : "Add to an album"}
    >
      {mediaIds && <PickerBody mediaIds={mediaIds} onClose={onClose} onAdded={onAdded} />}
    </Dialog>
  );
}

function PickerBody({
  mediaIds,
  onClose,
  onAdded,
}: {
  mediaIds: string[];
  onClose: () => void;
  onAdded?: () => void;
}) {
  const toast = useToast();
  const { addToAlbum } = useMediaActions();
  const [albums, setAlbums] = useState<AlbumSummary[] | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ items: AlbumSummary[] }>("/api/albums")
      .then((data) => setAlbums(data.items))
      .catch((err) => {
        toast(errorMessage(err), "error");
        setAlbums([]);
      });
  }, [toast]);

  const add = async (target: () => Promise<{ id: string; name: string }>) => {
    setBusy(true);
    try {
      await addToAlbum(await target(), mediaIds);
      onAdded?.();
      onClose();
    } catch (err) {
      toast(errorMessage(err), "error");
      setBusy(false);
    }
  };

  return (
    <>
      <form
        className="flex gap-2 px-6 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          void add(() =>
            api<{ item: AlbumSummary }>("/api/albums", {
              method: "POST",
              json: { name: name.trim() },
            }).then((data) => data.item)
          );
        }}
      >
        <input
          className="field"
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
          placeholder="New album name"
          aria-label="New album name"
        />
        <button className="btn btn-quiet" disabled={busy || !name.trim()}>
          <Plus className="size-4" />
          Create
        </button>
      </form>
      <ul className="min-h-40 overflow-y-auto px-3 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {albums === null
          ? Array.from({ length: 4 }, (_, i) => <li key={i} className="skeleton mx-3 mb-2 h-14" />)
          : albums.map((album) => (
              <li key={album.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void add(async () => album)}
                  className="flex w-full items-center gap-4 rounded-lg p-3 text-left hover:bg-ink/7 disabled:opacity-50"
                >
                  <span className="size-12 shrink-0 overflow-hidden rounded-[3px] bg-ink/8">
                    {album.coverUrl && (
                      <img src={album.coverUrl} alt="" className="size-full object-cover" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{album.name}</span>
                    <span className="text-sm text-ink-3">
                      {plural(album.itemCount, "memory", "memories")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
      </ul>
    </>
  );
}
