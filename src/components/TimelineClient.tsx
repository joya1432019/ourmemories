"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { MediaItem, MediaMonth, MediaPage, SpecialDateItem } from "@/types/api";
import { api, errorMessage } from "@/lib/api-client";
import { cn, formatDay, monthLabel, monthRange } from "@/lib/format";
import { buildStory } from "@/lib/story";
import { useMediaList } from "@/lib/use-media-list";
import { ConfirmDialog } from "./Dialog";
import { EmptyState } from "./EmptyState";
import { ListEnd } from "./ListEnd";
import { GridSkeleton, useMediaSurface } from "./MediaGrid";
import { SpecialDateDialog } from "./SpecialDateDialog";
import { useDates } from "./TimeZone";
import { useToast } from "./ToastProvider";

/** Extremes are cropped, so a panorama can't squash the photos beside it. */
const ratioOf = ({ width, height }: MediaItem) =>
  width && height ? Math.min(2.2, Math.max(0.6, width / height)) : 0.8;

export function TimelineClient({
  initial,
  months,
  specialDates,
  by,
  month,
}: {
  initial: MediaPage;
  months: MediaMonth[];
  specialDates: SpecialDateItem[];
  by: "taken" | "added";
  /** YYYY-MM to start from, or "" for the latest. */
  month: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const dates = useDates();
  const [addingDate, setAddingDate] = useState(false);
  const [removing, setRemoving] = useState<SpecialDateItem | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const upTo = month ? monthRange(month).to : undefined;
  const list = useMediaList(initial, { sort: by === "added" ? "newest" : "captured_desc", to: upTo });
  const surface = useMediaSurface({ items: list.items, onNearEnd: list.loadMore });

  const story = buildStory(list.items, specialDates, {
    dayOf: (m) => dates.day(by === "added" ? m.createdAt : (m.capturedAt ?? m.createdAt)),
    hasMore: list.hasMore,
    upTo,
  });

  const removeDate = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api(`/api/special-dates/${removing.id}`, { method: "DELETE" });
      toast(`${removing.title} removed`);
      router.refresh();
    } catch (err) {
      toast(errorMessage(err), "error");
    }
    setBusy(false);
    setConfirming(false);
  };

  return (
    <div className="page">
      <header className="mb-14 flex flex-wrap items-end justify-between gap-x-8 gap-y-6">
        <h1 className="t-display">Our Story</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Order by" className="flex rounded-lg bg-ink/6 p-1 text-sm">
            {(["taken", "added"] as const).map((option) => (
              <Link
                key={option}
                href={option === "taken" ? "/timeline" : "/timeline?by=added"}
                scroll={false}
                aria-current={by === option ? "true" : undefined}
                className={cn(
                  "rounded-md px-3.5 py-1.5 transition-colors",
                  by === option ? "bg-ink text-canvas" : "text-ink-2 hover:text-ink"
                )}
              >
                {option === "taken" ? "Date taken" : "Date added"}
              </Link>
            ))}
          </div>
          {by === "taken" && months.length > 1 && (
            <select
              aria-label="Go to a month"
              className="field w-auto"
              value={month}
              onChange={(e) => router.push(e.target.value ? `/timeline?month=${e.target.value}` : "/timeline")}
            >
              <option value="">From the latest</option>
              {months.map((m) => (
                <option key={m.month} value={m.month}>
                  {monthLabel(m.month)}
                </option>
              ))}
            </select>
          )}
          <button type="button" className="btn btn-quiet min-h-11" onClick={() => setAddingDate(true)}>
            <Plus className="size-4" />
            Special date
          </button>
        </div>
      </header>

      {list.status === "loading" ? (
        <GridSkeleton />
      ) : story.length === 0 && !list.error ? (
        <EmptyState
          title="The first page is blank"
          action={
            <Link href="/upload" className="btn btn-primary">
              Add memories
            </Link>
          }
        >
          Photos and videos arrange themselves here by the day they were taken. Mark the days that
          matter with a special date.
        </EmptyState>
      ) : (
        story.map(({ day, items, specialDates: marks }, i) => {
          const previous = story[i - 1]?.day;
          const newYear = previous?.slice(0, 4) !== day.slice(0, 4);
          const newMonth = previous?.slice(0, 7) !== day.slice(0, 7);
          return (
            <section key={day} aria-label={formatDay(day)}>
              {newYear && (
                <h2 className={cn("font-serif text-[clamp(4.5rem,14vw,10rem)] font-light leading-none tracking-[-0.04em] text-ink/14", i > 0 && "mt-24")}>
                  {day.slice(0, 4)}
                </h2>
              )}
              {newMonth && (
                <h3 className={cn("t-title mb-8", newYear ? "mt-2" : "mt-16")}>
                  {formatDay(day, { month: "long" })}
                </h3>
              )}
              <div className="grid gap-x-8 gap-y-4 pb-12 md:grid-cols-[6.5rem_1fr]">
                <p className="flex items-baseline gap-3 self-start md:sticky md:top-8 md:block">
                  <span className="font-serif text-5xl font-light leading-none tracking-tight tabular-nums">
                    {Number(day.slice(8))}
                  </span>
                  <span className="text-ink-2 md:mt-1.5 md:block">{formatDay(day, { weekday: "long" })}</span>
                </p>
                <div className="min-w-0">
                  {marks.map((mark) => (
                    <div key={mark.id} className={cn("group/mark flex items-start gap-3", items.length > 0 && "mb-6")}>
                      <div className="min-w-0">
                        <p className="font-serif text-3xl font-light italic leading-tight text-champagne">{mark.title}</p>
                        {mark.note && <p className="mt-2 max-w-prose whitespace-pre-line text-ink-2">{mark.note}</p>}
                      </div>
                      <button
                        type="button"
                        className="icon-btn -mt-1 transition-opacity focus-visible:opacity-100 group-hover/mark:opacity-100 [@media(hover:hover)]:opacity-0"
                        aria-label={`Remove ${mark.title}`}
                        onClick={() => {
                          setRemoving(mark);
                          setConfirming(true);
                        }}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  ))}
                  {items.length > 0 && (
                    <div className="photo-rows">
                      {items.map((item) => (
                        <div key={item.id} style={{ "--ratio": ratioOf(item) } as React.CSSProperties}>
                          {surface.tile(item)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          );
        })
      )}
      <ListEnd
        hasMore={list.hasMore}
        loading={list.status !== "idle"}
        error={list.error}
        onVisible={list.loadMore}
        onRetry={list.retry}
      />

      {surface.overlays}
      <SpecialDateDialog open={addingDate} onClose={() => setAddingDate(false)} onAdded={() => router.refresh()} />
      <ConfirmDialog
        open={confirming}
        title={`Remove ${removing?.title}?`}
        description="It disappears from our story for both of you. Photos from that day stay."
        confirmLabel="Remove date"
        loading={busy}
        onConfirm={() => void removeDate()}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
