"use client";

import { useMemo } from "react";
import { useToast } from "@/components/ToastProvider";
import type { MediaItem } from "@/types/api";
import { api, errorMessage } from "./api-client";
import { plural } from "./format";
import { publishMedia } from "./media-bus";

/** Everything a person can do to a memory: calls the API, updates every list, reports back. */
export function useMediaActions() {
  const toast = useToast();
  return useMemo(() => {
    const toggleFavorite = async (item: MediaItem) => {
      const set = (isFavorite: boolean) =>
        publishMedia({ kind: "update", id: item.id, patch: { isFavorite } });
      set(!item.isFavorite);
      try {
        const data = await api<{ isFavorite: boolean }>(`/api/media/${item.id}/favorite`, {
          method: "POST",
        });
        set(data.isFavorite);
      } catch (err) {
        set(item.isFavorite);
        toast(errorMessage(err), "error");
      }
    };

    /** Resolves to the ids that made it to Trash; the rest stay where they were. */
    const moveToTrash = async (ids: string[]): Promise<string[]> => {
      const { done, failed, firstError } = await runAll(ids, (id) =>
        api(`/api/media/${id}`, { method: "DELETE" })
      );
      if (failed) {
        toast(
          ids.length === 1
            ? errorMessage(firstError)
            : `${done.length} moved to Trash, ${failed} could not be moved. Try those again.`,
          "error"
        );
      } else {
        toast(ids.length === 1 ? "Moved to Trash" : `${plural(done.length, "memory", "memories")} moved to Trash`);
      }
      return done;
    };

    const rename = async (item: MediaItem, fileName: string) => {
      const data = await api<{ fileName: string }>(`/api/media/${item.id}`, {
        method: "PATCH",
        json: { fileName },
      });
      publishMedia({ kind: "update", id: item.id, patch: { fileName: data.fileName } });
    };

    const addToAlbum = async (album: { id: string; name: string }, ids: string[]) => {
      // The API accepts 100 at a time.
      for (let i = 0; i < ids.length; i += 100) {
        await api(`/api/albums/${album.id}/media`, {
          method: "POST",
          json: { mediaIds: ids.slice(i, i + 100) },
        });
      }
      toast(`Added to ${album.name}`);
    };

    const removeFromAlbum = async (albumId: string, ids: string[]) => {
      try {
        for (let i = 0; i < ids.length; i += 100) {
          await api(`/api/albums/${albumId}/media`, {
            method: "DELETE",
            json: { mediaIds: ids.slice(i, i + 100) },
          });
        }
        publishMedia({ kind: "leave-album", albumId, ids });
        toast("Removed from this album");
      } catch (err) {
        toast(errorMessage(err), "error");
      }
    };

    // shortcut: one browser download per file, so browsers ask once to allow several; stream a
    // zip from the server if large selections become common.
    const download = async (items: MediaItem[]) => {
      for (const item of items) {
        const link = document.createElement("a");
        link.href = item.downloadUrl;
        link.download = item.fileName;
        document.body.append(link);
        link.click();
        link.remove();
        if (items.length > 1) await new Promise((resolve) => setTimeout(resolve, 700));
      }
    };

    return { toggleFavorite, moveToTrash, rename, addToAlbum, removeFromAlbum, download };
  }, [toast]);
}

/** Runs a request per id, four at a time, and keeps going past failures. */
async function runAll(ids: string[], task: (id: string) => Promise<unknown>) {
  const queue = [...ids];
  const done: string[] = [];
  let failed = 0;
  let firstError: unknown;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let id = queue.shift(); id; id = queue.shift()) {
        try {
          await task(id);
          done.push(id);
        } catch (err) {
          failed += 1;
          firstError ??= err;
        }
      }
    })
  );
  return { done, failed, firstError };
}
