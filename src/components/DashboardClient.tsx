"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense } from "react";
import type { AlbumSummary, DriveStatusPayload } from "@/types/api";
import { formatBytes, monthLabel, plural } from "@/lib/format";
import { useMediaChanges } from "@/lib/media-bus";
import type { DashboardSummary } from "@/lib/media-queries";
import { AlbumCard } from "./AlbumCard";
import { DriveNotice, StorageMeter } from "./DriveNotice";
import { HomeHero } from "./HomeHero";
import { MediaShelf } from "./MediaShelf";
import { useDates } from "./TimeZone";

export function DashboardClient({
  userName,
  greeting,
  today,
  daysSinceMilestone,
  summary,
  albums,
  drive,
}: {
  userName: string;
  greeting: string;
  /** ISO time the page was rendered. */
  today: string;
  daysSinceMilestone: number | null;
  summary: DashboardSummary;
  albums: AlbumSummary[];
  drive: Promise<DriveStatusPayload>;
}) {
  const router = useRouter();
  const dates = useDates();
  useMediaChanges((change) => change.kind === "added" && router.refresh());

  const total = summary.totalPhotos + summary.totalVideos;
  const thisYear = Number(dates.day(today).slice(0, 4));
  const filledAlbums = albums.filter((a) => a.itemCount > 0).slice(0, 4);

  const welcome = (
    <>
      <p className="text-ink-2">
        {dates.date(today, { weekday: "long", month: "long", day: "numeric" })}
      </p>
      <h1 className="t-display mt-2">
        {greeting}, {userName}
      </h1>
      {summary.primaryMilestone && daysSinceMilestone !== null && (
        <p className="mt-4 max-w-md font-serif text-lg italic text-ink-2">
          {summary.primaryMilestone.title}, {plural(daysSinceMilestone, "day")} ago
        </p>
      )}
    </>
  );

  return (
    <>
      <HomeHero items={summary.featured} startAt={Math.floor(Date.parse(today) / 86_400_000)}>
        {welcome}
      </HomeHero>

      <div className="space-y-16 px-4 pt-8 sm:px-8 lg:space-y-24 lg:px-10 lg:pt-12">
        <Suspense fallback={null}>
          <DriveNotice status={drive} />
        </Suspense>

        {total === 0 && (
          <section className="py-10">
            <h2 className="t-title max-w-lg">It starts with one photo</h2>
            <p className="mt-4 max-w-md text-ink-2">
              Add a few favorites and this page becomes yours: the latest photos, the same day in
              other years, the albums you make together.
            </p>
            <Link href="/upload" className="btn btn-primary mt-7">
              Add the first memories
            </Link>
          </section>
        )}

        {summary.onThisDay.length > 0 && (
          <Section
            title="On this day"
            note={[
              ...new Set(
                summary.onThisDay.map((m) => {
                  const years = thisYear - Number(dates.day(m.capturedAt ?? m.createdAt).slice(0, 4));
                  return years === 1 ? "Last year" : `${years} years ago`;
                })
              ),
            ].join(", ")}
          >
            <MediaShelf items={summary.onThisDay} variant="photos" />
          </Section>
        )}

        {summary.recentPhotos.length > 0 && (
          <Section title="Recent photos" href="/gallery" linkLabel="All photos">
            <MediaShelf items={summary.recentPhotos} variant="photos" />
          </Section>
        )}

        {filledAlbums.length > 0 && (
          <Section title="Albums" href="/albums" linkLabel="All albums">
            <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4 xl:gap-x-8">
              {filledAlbums.map((album) => (
                <AlbumCard key={album.id} album={album} />
              ))}
            </div>
          </Section>
        )}

        {summary.recentVideos.length > 0 && (
          <Section title="Recent videos" href="/videos" linkLabel="All videos">
            <MediaShelf items={summary.recentVideos} variant="videos" />
          </Section>
        )}

        {summary.months.length > 1 && (
          <Section title="Our story so far" href="/timeline" linkLabel="Open our story">
            <div className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 sm:-mx-8 sm:scroll-px-8 sm:px-8 lg:-mx-10 lg:scroll-px-10 lg:px-10">
              {summary.months.map((month) => (
                <Link
                  key={month.month}
                  href={`/timeline?month=${month.month}`}
                  className="group w-36 shrink-0 snap-start sm:w-44"
                >
                  <div className="aspect-[3/4] overflow-hidden rounded-[3px] bg-surface">
                    <img
                      src={month.coverUrl}
                      alt=""
                      loading="lazy"
                      className="size-full object-cover transition-transform duration-700 ease-out-soft group-hover:scale-[1.04]"
                    />
                  </div>
                  <p className="mt-3 font-serif text-lg leading-tight">{monthLabel(month.month)}</p>
                  <p className="text-sm text-ink-3">{plural(month.count, "memory", "memories")}</p>
                </Link>
              ))}
            </div>
          </Section>
        )}

        {total > 0 && (
          <section className="grid gap-x-16 gap-y-12 pb-6 md:grid-cols-[3fr_2fr]">
            <div>
              <h2 className="t-heading">Lately</h2>
              <ul className="mt-4">
                {summary.recentActivity.map((entry) => (
                  <li key={entry.id} className="flex justify-between gap-6 py-1.5">
                    <span className="min-w-0 break-words text-ink-2">{entry.summary}</span>
                    <span className="shrink-0 text-sm text-ink-3" suppressHydrationWarning>
                      {dates.relative(entry.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="t-heading">What we’ve kept</h2>
              <p className="mt-4 text-ink-2">
                {plural(summary.totalPhotos, "photo")}, {plural(summary.totalVideos, "video")} and{" "}
                {plural(summary.totalAlbums, "album")}, {formatBytes(summary.totalBytes)} in all.
              </p>
              <p className="mb-6 mt-1 text-ink-2">
                {summary.uploaders.map((u) => `${u.displayName} added ${u.count.toLocaleString("en-US")}`).join(", ")}.
              </p>
              <Suspense fallback={<div className="skeleton h-9" />}>
                <StorageMeter status={drive} />
              </Suspense>
            </div>
          </section>
        )}
      </div>
    </>
  );
}

function Section({
  title,
  note,
  href,
  linkLabel,
  children,
}: {
  title: string;
  note?: string;
  href?: string;
  linkLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-6 flex items-baseline justify-between gap-4">
        <h2 className="t-title">{title}</h2>
        {note && <p className="text-ink-2">{note}</p>}
        {href && (
          <Link href={href} className="shrink-0 text-ink-2 underline decoration-ink/25 underline-offset-4 hover:text-ink hover:decoration-ink">
            {linkLabel}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
