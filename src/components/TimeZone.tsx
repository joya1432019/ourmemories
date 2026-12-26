"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo } from "react";
import { dayKey, formatDate, formatRelativeTime } from "@/lib/format";
import { parseTimeZone, savePref } from "@/lib/prefs";

const TimeZoneContext = createContext("UTC");

/**
 * The server can't know the visitor's time zone on a first visit, so it renders in the zone saved
 * in a cookie. If the browser disagrees, save the real one and render again.
 */
export function TimeZoneProvider({
  timeZone,
  children,
}: {
  timeZone: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  useEffect(() => {
    const actual = parseTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    if (actual !== timeZone) {
      savePref("timeZone", actual);
      router.refresh();
    }
  }, [timeZone, router]);
  return <TimeZoneContext.Provider value={timeZone}>{children}</TimeZoneContext.Provider>;
}

export function useDates() {
  const timeZone = useContext(TimeZoneContext);
  return useMemo(
    () => ({
      date: (input: string | null | undefined, options?: Intl.DateTimeFormatOptions) =>
        formatDate(input, timeZone, options),
      day: (input: string) => dayKey(input, timeZone),
      relative: (input: string) => formatRelativeTime(input, timeZone),
    }),
    [timeZone]
  );
}
