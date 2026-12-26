"use client";

import type { MediaItem } from "@/types/api";

const KEY = "om_recent";
const LIMIT = 8;

/** The last few memories opened on this device. Cleared on sign-out. */
export function readRecentlyViewed(): MediaItem[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

export function rememberViewed(item: MediaItem) {
  try {
    const rest = readRecentlyViewed().filter((m) => m.id !== item.id);
    localStorage.setItem(KEY, JSON.stringify([item, ...rest].slice(0, LIMIT)));
  } catch {
    // Storage can be full or blocked; this list is only a convenience.
  }
}

export function forgetViewed(ids?: string[]) {
  try {
    if (!ids) localStorage.removeItem(KEY);
    else {
      const rest = readRecentlyViewed().filter((m) => !ids.includes(m.id));
      localStorage.setItem(KEY, JSON.stringify(rest));
    }
  } catch {
    // See above.
  }
}
