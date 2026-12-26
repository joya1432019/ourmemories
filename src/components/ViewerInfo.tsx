"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FolderMinus, Pencil, X } from "lucide-react";
import type { MediaItem } from "@/types/api";
import { api, errorMessage } from "@/lib/api-client";
import { displayName, formatBytes, formatDuration } from "@/lib/format";
import { useMediaActions } from "@/lib/use-media-actions";
import type { MenuItem } from "./Menu";
import { useDates } from "./TimeZone";
import { useToast } from "./ToastProvider";

export function ViewerInfo({
  item,
  albumId,
  albumsVersion,
  extraItems,
  onClose,
  onLeave,
}: {
  item: MediaItem;
  albumId?: string;
  /** Changes when the item joins an album, to refetch the list. */
  albumsVersion: number;
  /** Album actions; touch screens have no tile menu, so they live here too. */
  extraItems: MenuItem[];
  onClose: () => void;
  /** Closes the viewer before following a link. */
  onLeave: () => void;
}) {
  const toast = useToast();
  const dates = useDates();
  const { rename, removeFromAlbum } = useMediaActions();
  const [draft, setDraft] = useState<string | null>(null);
  const [albums, setAlbums] = useState<{ id: string; name: string }[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    api<{ item: { albums: { id: string; name: string }[] } }>(`/api/media/${item.id}`, {
      signal: controller.signal,
    })
      .then((data) => setAlbums(data.item.albums))
      .catch(() => undefined);
    return () => controller.abort();
  }, [item.id, albumsVersion]);

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const base = draft?.trim();
    if (!base) return;
    const extension = item.fileName.slice(displayName(item.fileName).length);
    try {
      if (base + extension !== item.fileName) await rename(item, base + extension);
      setDraft(null);
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  };

  const details: [string, string | null][] = [
    ["Taken", item.capturedAt && dates.date(item.capturedAt, { dateStyle: "long", timeStyle: "short" })],
    ["Added", `${dates.date(item.createdAt, { dateStyle: "long" })} by ${item.uploadedBy.displayName}`],
    ["Length", item.durationSeconds ? formatDuration(item.durationSeconds) : null],
    ["Dimensions", item.width && item.height ? `${item.width} × ${item.height}` : null],
    ["Original", `${formatBytes(item.fileSize)}, ${item.mimeType.split("/")[1]?.replace("quicktime", "mov").toUpperCase()}`],
  ];

  return (
    <aside
      aria-label="Details"
      className="absolute inset-x-0 bottom-0 z-20 max-h-[70dvh] overflow-y-auto rounded-t-2xl bg-raised p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl sm:static sm:max-h-none sm:w-84 sm:shrink-0 sm:rounded-none sm:bg-surface sm:shadow-none"
    >
      <div className="flex items-start justify-between gap-2">
        {draft === null ? (
          <h2 className="t-heading min-w-0 break-words">{displayName(item.fileName)}</h2>
        ) : (
          <form onSubmit={saveName} className="flex min-w-0 flex-1 gap-2">
            <input
              autoFocus
              className="field"
              aria-label="Name"
              value={draft}
              maxLength={180}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") {
                  e.preventDefault();
                  setDraft(null);
                }
              }}
            />
            <button className="btn btn-primary">Save</button>
          </form>
        )}
        <div className="-mr-2 -mt-1 flex">
          {draft === null && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Rename"
              onClick={() => setDraft(displayName(item.fileName))}
            >
              <Pencil className="size-4" />
            </button>
          )}
          <button type="button" className="icon-btn" aria-label="Close details" onClick={onClose}>
            <X className="size-5" />
          </button>
        </div>
      </div>

      <dl className="mt-6 space-y-4">
        {details.map(
          ([label, value]) =>
            value && (
              <div key={label}>
                <dt className="text-sm text-ink-3">{label}</dt>
                <dd>{value}</dd>
              </div>
            )
        )}
        <div>
          <dt className="text-sm text-ink-3">Albums</dt>
          <dd>
            {albums === null ? (
              <span className="skeleton mt-1 block h-5 w-32" />
            ) : albums.length === 0 ? (
              "Not in an album yet"
            ) : (
              <ul>
                {albums.map((album) => (
                  <li key={album.id}>
                    <Link
                      href={`/albums/${album.id}`}
                      onClick={onLeave}
                      className="inline-block py-1 underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
                    >
                      {album.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      </dl>

      {albumId && (
        <div className="mt-7 grid gap-2">
          {extraItems.map(({ label, icon: Icon, onSelect }) => (
            <button key={label} type="button" className="btn btn-quiet" onClick={onSelect}>
              <Icon className="size-4" />
              {label}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => void removeFromAlbum(albumId, [item.id])}
          >
            <FolderMinus className="size-4" />
            Remove from this album
          </button>
        </div>
      )}
    </aside>
  );
}
