import { requirePageSession } from "@/lib/auth";
import { monthRange } from "@/lib/format";
import { listMediaItems, listMediaMonths, listSpecialDates } from "@/lib/media-queries";
import { getPrefs } from "@/lib/prefs-server";
import { parseDay } from "@/lib/validation";
import { TimelineClient } from "@/components/TimelineClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Our Story" };

export default async function TimelinePage({
  searchParams,
}: {
  searchParams: Promise<{ by?: string | string[]; month?: string | string[] }>;
}) {
  const [session, { timeZone }, params] = await Promise.all([
    requirePageSession(),
    getPrefs(),
    searchParams,
  ]);
  const by = params.by === "added" ? "added" : "taken";
  const month =
    by === "taken" && typeof params.month === "string" && parseDay(`${params.month}-01`)
      ? params.month
      : "";

  const [initial, months, specialDates] = await Promise.all([
    listMediaItems({
      userId: session.userId,
      sort: by === "added" ? "newest" : "captured_desc",
      to: month ? monthRange(month).to : undefined,
      timeZone,
    }),
    listMediaMonths({ timeZone }),
    listSpecialDates(),
  ]);

  return (
    <TimelineClient
      key={by + month}
      initial={initial}
      months={months}
      specialDates={specialDates}
      by={by}
      month={month}
    />
  );
}
