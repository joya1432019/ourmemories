import { requirePageSession } from "@/lib/auth";
import { getDriveConnectionStatus } from "@/lib/drive";
import { canManageDriveStorage } from "@/lib/env";
import { dayKey, daysBetween, formatDate } from "@/lib/format";
import { getDashboardSummary, listAlbumsWithStats } from "@/lib/media-queries";
import { getPrefs } from "@/lib/prefs-server";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Home" };

function greetingFor(hour: number) {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

export default async function DashboardPage() {
  const [session, { timeZone }] = await Promise.all([requirePageSession(), getPrefs()]);
  // Not awaited: asking Google can take a second, and the page doesn't need to wait for it.
  const drive = getDriveConnectionStatus(canManageDriveStorage(session.username));
  const [summary, albums] = await Promise.all([
    getDashboardSummary(session.userId, timeZone),
    listAlbumsWithStats(),
  ]);
  const now = new Date();
  const milestone = summary.primaryMilestone;
  const days = milestone ? daysBetween(milestone.date, dayKey(now, timeZone)) : -1;

  return (
    <DashboardClient
      userName={session.displayName}
      greeting={greetingFor(Number(formatDate(now, timeZone, { hour: "numeric", hourCycle: "h23" })))}
      today={now.toISOString()}
      daysSinceMilestone={days > 0 ? days : null}
      summary={summary}
      albums={albums}
      drive={drive}
    />
  );
}
