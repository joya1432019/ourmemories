"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Play } from "lucide-react";
import type { MediaItem } from "@/types/api";
import { displayName } from "@/lib/format";
import { useLiveItems } from "@/lib/media-bus";
import { useMediaSurface } from "./MediaGrid";
import { useDates } from "./TimeZone";

/** One memory, large. A different favourite leads each day; the arrow turns to the next. */
export function HomeHero({
  items: initial,
  startAt,
  children,
}: {
  items: MediaItem[];
  startAt: number;
  children: React.ReactNode;
}) {
  const dates = useDates();
  const items = useLiveItems(initial);
  const surface = useMediaSurface({ items });
  const [turn, setTurn] = useState(startAt);
  const item = items[turn % items.length];
  if (!item) return <div className="page pb-10">{children}</div>;

  return (
    <section
      data-media-id={item.id}
      className="on-dark relative isolate flex min-h-[34rem] flex-col justify-end overflow-hidden bg-[#0d0914] text-ink sm:h-[82dvh] sm:max-h-[56rem]"
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={item.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.9 }}
          className="absolute inset-0 -z-10"
        >
          <img src={item.thumbnailUrl} alt="" className="absolute inset-0 size-full object-cover blur-md" />
          <img
            src={`${item.thumbnailUrl}?size=large`}
            alt=""
            fetchPriority="high"
            className="absolute inset-0 size-full object-cover object-[50%_38%]"
          />
          <div className="absolute inset-0 bg-linear-to-t from-[#0d0914]/92 via-[#150d24]/28 via-55% to-[#150d24]/20" />
        </motion.div>
      </AnimatePresence>

      <button
        type="button"
        aria-label={`Open ${displayName(item.fileName)}`}
        onClick={(e) => surface.open(item, e.currentTarget.parentElement)}
        className="absolute inset-0 focus-visible:outline-offset-[-4px]"
      />
      <div className="pointer-events-none relative flex flex-wrap items-end justify-between gap-x-10 gap-y-6 px-4 pb-8 pt-40 sm:px-8 lg:px-10 lg:pb-10">
        <div>{children}</div>
        <div className="flex items-center gap-4">
          <p className="flex items-center gap-2 text-ink-2">
            {item.mediaType === "video" && <Play className="size-3.5 fill-current" />}
            {dates.date(item.capturedAt ?? item.createdAt, { month: "long", day: "numeric", year: "numeric" })}
          </p>
          {items.length > 1 && (
            <button
              type="button"
              aria-label="Show another memory"
              title="Another memory"
              onClick={() => setTurn((turn + 1) % items.length)}
              className="icon-btn pointer-events-auto bg-white/12 text-ink"
            >
              <ArrowRight className="size-5" />
            </button>
          )}
        </div>
      </div>
      {surface.overlays}
    </section>
  );
}
