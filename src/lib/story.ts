import type { MediaItem, SpecialDateItem } from "@/types/api";

export interface StoryDay {
  /** YYYY-MM-DD */
  day: string;
  items: MediaItem[];
  specialDates: SpecialDateItem[];
}

/**
 * Weaves special dates into the days that have photos, newest first. While more photos are still
 * to load, dates older than the last loaded day wait, so nothing is inserted above the reader.
 */
export function buildStory(
  items: MediaItem[],
  specialDates: SpecialDateItem[],
  options: { dayOf: (item: MediaItem) => string; hasMore: boolean; upTo?: string }
): StoryDay[] {
  const days = new Map<string, StoryDay>();
  const at = (day: string) => {
    let entry = days.get(day);
    if (!entry) days.set(day, (entry = { day, items: [], specialDates: [] }));
    return entry;
  };
  for (const item of items) at(options.dayOf(item)).items.push(item);
  const oldestLoaded = [...days.keys()].sort()[0];
  for (const date of specialDates) {
    if (options.upTo && date.date > options.upTo) continue;
    if (options.hasMore && oldestLoaded && date.date < oldestLoaded) continue;
    at(date.date).specialDates.push(date);
  }
  return [...days.values()].sort((a, b) => (a.day < b.day ? 1 : -1));
}
