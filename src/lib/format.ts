import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || !Number.isFinite(bytes) || bytes < 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

/** File names are kept as uploaded; the extension is noise once a memory is on screen. */
export function displayName(fileName: string): string {
  return fileName.replace(/\.[a-z0-9]{2,5}$/i, "") || fileName;
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** `timeZone` is explicit so the server and the browser always print the same day. */
export function formatDate(
  input: string | Date | null | undefined,
  timeZone: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" }
): string {
  const date = new Date(input ?? NaN);
  if (Number.isNaN(date.getTime())) return "—";
  const key = timeZone + JSON.stringify(options);
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", { ...options, timeZone });
    formatters.set(key, formatter);
  }
  return formatter.format(date);
}

/** YYYY-MM-DD as seen in `timeZone`. */
export function dayKey(input: string | Date, timeZone: string): string {
  const part = (options: Intl.DateTimeFormatOptions) => formatDate(input, timeZone, options);
  return `${part({ year: "numeric" })}-${part({ month: "2-digit" })}-${part({ day: "2-digit" })}`;
}

/** "March 2026" for a YYYY-MM key. */
export function monthLabel(month: string): string {
  return formatDate(`${month}-15T12:00:00Z`, "UTC", { month: "long", year: "numeric" });
}

/** First and last calendar day of a YYYY-MM month. */
export function monthRange(month: string): { from: string; to: string } {
  const [year, index] = month.split("-").map(Number) as [number, number];
  const last = new Date(Date.UTC(year, index, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

export function formatRelativeTime(input: string, timeZone: string): string {
  const minutes = Math.floor((Date.now() - new Date(input).getTime()) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(input, timeZone);
}

/** Whole days from one YYYY-MM-DD to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** A date with no time of day, such as a special date. */
export function formatDay(day: string, options: Intl.DateTimeFormatOptions = { dateStyle: "long" }): string {
  return formatDate(`${day}T12:00:00Z`, "UTC", options);
}
