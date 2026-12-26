"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ImagePlus, MoreHorizontal, Pencil, Trash2, Upload, ImageUp } from "lucide-react";
import type { MediaPage } from "@/types/api";
import { api, errorMessage } from "@/lib/api-client";
import { plural } from "@/lib/format";
import { useMediaChanges } from "@/lib/media-bus";
import type { Layout } from "@/lib/prefs";
import { useMediaList } from "@/lib/use-media-list";
import { AlbumAddPhotos } from "./AlbumAddPhotos";
import { AlbumFormDialog } from "./AlbumForm";
import { ConfirmDialog } from "./Dialog";
import { EmptyState } from "./EmptyState";
import { ListEnd } from "./ListEnd";
import { GridSkeleton, MediaSections, useMediaSurface } from "./MediaGrid";
import { MediaImage } from "./MediaImage";
import { Menu } from "./Menu";
import { useDates } from "./TimeZone";
import { useToast } from "./ToastProvider";

export function AlbumDetailClient({
  initialAlbum,
  initial,
  layout,
}: {
  initialAlbum: {
    id: string;
    name: string;
    description: string | null;
    coverMediaId: string | null;
    createdAt: string;
  };
  initial: MediaPage;
  layout: Layout;
}) {
  const router = useRouter();
  const toast = useToast();
  const dates = useDates();
  const [album, setAlbum] = useState(initialAlbum);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  const list = useMediaList(initial, { albumId: album.id });
  const surface = useMediaSurface({
    items: list.items,
    onNearEnd: list.loadMore,
    albumId: album.id,
    extraItems: (item) =>
      item.id === album.coverMediaId
        ? []
        : [{ label: "Use as album cover", icon: ImageUp, onSelect: () => void setCover(item.id) }],
  });

  const setCover = async (mediaId: string) => {
    try {
      await api(`/api/albums/${album.id}`, { method: "PATCH", json: { coverMediaId: mediaId } });
      setAlbum((prev) => ({ ...prev, coverMediaId: mediaId }));
      toast("Album cover changed");
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  };

  useMediaChanges((change) => {
    if (change.kind === "remove" && album.coverMediaId && change.ids.includes(album.coverMediaId)) {
      setAlbum((prev) => ({ ...prev, coverMediaId: null }));
    }
  });

  const remove = async () => {
    setBusy(true);
    try {
      await api(`/api/albums/${album.id}`, { method: "DELETE" });
      toast(`${album.name} deleted`);
      router.replace("/albums");
    } catch (err) {
      toast(errorMessage(err), "error");
      setBusy(false);
      setDeleting(false);
    }
  };

  const coverUrl = album.coverMediaId
    ? `/api/media/${album.coverMediaId}/thumbnail`
    : list.items[0]?.thumbnailUrl;

  return (
    <div className="page">
      <Link href="/albums" className="-ml-1 inline-flex items-center gap-2 py-2 text-ink-2 hover:text-ink">
        <ArrowLeft className="size-4" />
        Albums
      </Link>

      <header className="mb-10 mt-4 grid items-end gap-x-12 gap-y-7 md:grid-cols-[1fr_minmax(0,24rem)]">
        <div className="order-2 md:order-1">
          <h1 className="t-display break-words">{album.name}</h1>
          {album.description && (
            <p className="mt-5 max-w-prose text-base text-ink-2">{album.description}</p>
          )}
          <p className="mt-4 text-sm text-ink-3">
            {plural(list.total, "memory", "memories")}, begun {dates.date(album.createdAt, { dateStyle: "long" })}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
              <ImagePlus className="size-4" />
              Add from library
            </button>
            {list.items.length > 0 && (
              <button
                type="button"
                className="btn btn-quiet"
                onClick={surface.selection.selecting ? surface.selection.stop : surface.selection.start}
              >
                {surface.selection.selecting ? "Done" : "Select"}
              </button>
            )}
            <Menu
              label="Album options"
              icon={MoreHorizontal}
              items={[
                {
                  label: "Upload to this album",
                  icon: Upload,
                  onSelect: () => router.push(`/upload?album=${album.id}`),
                },
                { label: "Edit name and note", icon: Pencil, onSelect: () => setEditing(true) },
                { label: "Delete album", icon: Trash2, danger: true, onSelect: () => setDeleting(true) },
              ]}
            />
          </div>
        </div>
        {coverUrl && (
          <div className="relative order-1 aspect-[3/2] overflow-hidden rounded-[3px] bg-surface md:order-2">
            <MediaImage src={`${coverUrl}?size=large`} alt="" eager />
          </div>
        )}
      </header>

      {list.status === "loading" ? (
        <GridSkeleton />
      ) : list.items.length === 0 && !list.error ? (
        <EmptyState title="This one is still empty">
          Add photos and videos from the library, or drop new files anywhere on this page.
        </EmptyState>
      ) : (
        <MediaSections sections={[{ key: "all", items: list.items }]} layout={layout} renderTile={surface.tile} />
      )}
      <ListEnd
        hasMore={list.hasMore}
        loading={list.status !== "idle"}
        error={list.error}
        onVisible={list.loadMore}
        onRetry={list.retry}
      />

      {surface.overlays}
      <AlbumAddPhotos album={album} open={adding} onClose={() => setAdding(false)} onAdded={list.reload} />
      <AlbumFormDialog
        open={editing}
        title="Edit album"
        submitLabel="Save"
        initial={album}
        onClose={() => setEditing(false)}
        onSubmit={async (details) => {
          await api(`/api/albums/${album.id}`, { method: "PATCH", json: details });
          setAlbum((prev) => ({ ...prev, ...details }));
          setEditing(false);
        }}
      />
      <ConfirmDialog
        open={deleting}
        title={`Delete ${album.name}?`}
        description="The album goes away for both of you. Every photo and video in it stays in the library."
        confirmLabel="Delete album"
        loading={busy}
        onConfirm={() => void remove()}
        onCancel={() => setDeleting(false)}
      />
    </div>
  );
}
