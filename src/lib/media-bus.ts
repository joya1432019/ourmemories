"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { MediaItem } from "@/types/api";

export type MediaChange =
  | { kind: "update"; id: string; patch: Partial<MediaItem> }
  | { kind: "remove"; ids: string[] }
  | { kind: "leave-album"; albumId: string; ids: string[] }
  | { kind: "added" };

const bus = new EventTarget();

/** Tells every mounted list about a change, so the same memory never shows two states. */
export function publishMedia(change: MediaChange) {
  bus.dispatchEvent(new CustomEvent("change", { detail: change }));
}

export function useMediaChanges(handler: (change: MediaChange) => void) {
  const onChange = useEffectEvent(handler);
  useEffect(() => {
    const listener = (e: Event) => onChange((e as CustomEvent<MediaChange>).detail);
    bus.addEventListener("change", listener);
    return () => bus.removeEventListener("change", listener);
  }, []);
}

export function applyChange(items: MediaItem[], change: MediaChange): MediaItem[] {
  if (change.kind === "update") {
    return items.map((m) => (m.id === change.id ? { ...m, ...change.patch } : m));
  }
  if (change.kind === "remove") {
    return items.filter((m) => !change.ids.includes(m.id));
  }
  return items;
}

/** Server-rendered items that stay in step with changes made anywhere on the page. */
export function useLiveItems(initial: MediaItem[]): MediaItem[] {
  const [source, setSource] = useState(initial);
  const [items, setItems] = useState(initial);
  if (source !== initial) {
    setSource(initial);
    setItems(initial);
  }
  useMediaChanges((change) => setItems((prev) => applyChange(prev, change)));
  return items;
}
