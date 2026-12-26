"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MediaPage } from "@/types/api";
import { api, errorMessage } from "./api-client";
import { applyChange, useMediaChanges } from "./media-bus";

export type MediaFilters = Record<string, string | undefined>;

const PAGE_SIZE = 40;

/**
 * A paged, filterable media list. Pages by offset of what is on screen rather than by page
 * number, so deleting items never makes the next page skip any.
 */
export function useMediaList(initial: MediaPage | null, filters: MediaFilters) {
  const [page, setPage] = useState<MediaPage>(
    initial ?? { items: [], total: 0, hasMore: false }
  );
  const [status, setStatus] = useState<"idle" | "loading" | "more">(
    initial ? "idle" : "loading"
  );
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

  const query = new URLSearchParams(
    Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1]))
  ).toString();
  const loadedQuery = useRef(initial ? query : null);

  const load = useCallback(
    async (offset: number) => {
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      setStatus(offset ? "more" : "loading");
      setError(null);
      try {
        const next = await api<MediaPage>(
          `/api/media?${query}&limit=${PAGE_SIZE}&offset=${offset}`,
          { signal: controller.signal }
        );
        setPage((prev) => {
          if (!offset) return next;
          const known = new Set(prev.items.map((m) => m.id));
          return {
            ...next,
            items: [...prev.items, ...next.items.filter((m) => !known.has(m.id))],
          };
        });
        setStatus("idle");
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(errorMessage(err));
        setStatus("idle");
      }
    },
    [query]
  );

  // The first page arrives with the HTML; fetch only once the filters differ from it.
  useEffect(() => {
    if (loadedQuery.current === query) return;
    const timer = setTimeout(() => {
      loadedQuery.current = query;
      void load(0);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, load]);

  useEffect(() => () => request.current?.abort(), []);

  useMediaChanges((change) => {
    // New uploads appear on their own, unless that would pull the page from under a reader.
    if (change.kind === "added") {
      if (window.scrollY < window.innerHeight) void load(0);
      return;
    }
    const effective =
      change.kind === "leave-album" && change.albumId === filters.albumId
        ? ({ kind: "remove", ids: change.ids } as const)
        : change;
    setPage((prev) => {
      const items = applyChange(prev.items, effective);
      return { ...prev, items, total: prev.total - (prev.items.length - items.length) };
    });
  });

  const { hasMore, items } = page;
  const loadMore = useCallback(() => {
    if (hasMore && status === "idle" && !error) void load(items.length);
  }, [hasMore, status, error, load, items.length]);

  return {
    ...page,
    status,
    error,
    loadMore,
    retry: () => void load(items.length && hasMore ? items.length : 0),
    reload: () => void load(0),
  };
}
