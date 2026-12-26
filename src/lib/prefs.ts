/** Display preferences, stored in plain cookies so the server renders them without a flash. */
export const THEMES = ["dark", "light", "system"] as const;
export const LAYOUTS = ["masonry", "grid", "compact"] as const;
export const SORTS = [
  "captured_desc",
  "captured_asc",
  "newest",
  "name_asc",
  "size_desc",
] as const;

export type Theme = (typeof THEMES)[number];
export type Layout = (typeof LAYOUTS)[number];
export type Sort = (typeof SORTS)[number];

export const SORT_LABELS: Record<Sort, string> = {
  captured_desc: "Newest first",
  captured_asc: "Oldest first",
  newest: "Recently added",
  name_asc: "Name",
  size_desc: "Largest",
};

export interface Prefs {
  theme: Theme;
  layout: Layout;
  sort: Sort;
  timeZone: string;
}

export function parsePrefs(get: (name: string) => string | undefined): Prefs {
  const oneOf = <T extends string>(allowed: readonly T[], value?: string) =>
    allowed.find((option) => option === value) ?? allowed[0]!;
  return {
    theme: oneOf(THEMES, get("om_theme")),
    layout: oneOf(LAYOUTS, get("om_layout")),
    sort: oneOf(SORTS, get("om_sort")),
    timeZone: parseTimeZone(get("om_timeZone")),
  };
}

/** IANA names only: PostgreSQL reads bare offsets such as "+05:30" with the sign flipped. */
export function parseTimeZone(value?: string): string {
  if (!value || !/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(value)) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return "UTC";
  }
}

export function savePref(name: keyof Prefs, value: string) {
  document.cookie = `om_${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; samesite=lax`;
}
