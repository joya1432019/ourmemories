"use client";

import { useMemo, useState, type FormEvent } from "react";
import { motion } from "motion/react";
import { CalendarHeart, Play, Plus, Trash2, X } from "lucide-react";
import type { AlbumSummary, MediaItem, SpecialDateItem } from "@/types/api";
import { formatDate, formatDuration, formatMonthYear } from "@/lib/format";
import { MediaLightbox } from "./MediaLightbox";

export function TimelineClient({
  initialMedia,
  initialSpecialDates,
  albums,
}: {
  initialMedia: MediaItem[];
  initialSpecialDates: SpecialDateItem[];
  albums: AlbumSummary[];
}) {
  const [media, setMedia] = useState(initialMedia);
  const [specialDates, setSpecialDates] = useState(initialSpecialDates);
  const [dateMode, setDateMode] = useState<"captured" | "uploaded">("captured");
  const [lightboxList, setLightboxList] = useState<MediaItem[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const grouped = useMemo(() => {
    const map = new Map<string, { label: string; sortKey: number; items: MediaItem[] }>();
    for (const item of media) {
      const refIso =
        dateMode === "captured" ? item.capturedAt || item.createdAt : item.createdAt;
      const d = new Date(refIso);
      const label = formatMonthYear(d);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const existing = map.get(key);
      if (existing) existing.items.push(item);
      else map.set(key, { label, sortKey: d.getFullYear() * 100 + d.getMonth(), items: [item] });
    }
    return Array.from(map.values()).sort((a, b) => b.sortKey - a.sortKey);
  }, [media, dateMode]);

  const addSpecialDate = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) return;
    setBusy(true);
    try {
      const res = await fetch("/api/special-dates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          date,
          note: note.trim() || null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.item) {
        setSpecialDates((prev) =>
          [
            {
              id: data.item.id,
              title: data.item.title,
              date: data.item.date,
              note: data.item.note,
              createdByName: "You",
              createdAt: data.item.createdAt,
            },
            ...prev,
          ].sort((a, b) => (a.date < b.date ? 1 : -1))
        );
        setTitle("");
        setDate("");
        setNote("");
        setShowAdd(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const deleteSpecialDate = async (id: string) => {
    const res = await fetch(`/api/special-dates/${id}`, { method: "DELETE" });
    if (res.ok) {
      setSpecialDates((prev) => prev.filter((d) => d.id !== id));
    }
  };

  return (
    <div className="space-y-9">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] uppercase tracking-[0.24em] text-gold">
            Chronicle
          </p>
          <h1 className="mt-2 font-display text-4xl font-light tracking-wide text-cream sm:text-5xl">
            Timeline
          </h1>
          <p className="mt-1.5 text-sm text-cream-muted">
            Memories woven by month and year, alongside our special dates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="glass-panel inline-flex rounded-full p-1">
            <button
              type="button"
              onClick={() => setDateMode("captured")}
              className={`rounded-full px-3.5 py-1.5 text-xs transition ${
                dateMode === "captured"
                  ? "bg-burgundy text-cream"
                  : "text-stone-warm hover:text-cream"
              }`}
            >
              Capture Date
            </button>
            <button
              type="button"
              onClick={() => setDateMode("uploaded")}
              className={`rounded-full px-3.5 py-1.5 text-xs transition ${
                dateMode === "uploaded"
                  ? "bg-burgundy text-cream"
                  : "text-stone-warm hover:text-cream"
              }`}
            >
              Upload Date
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5 text-gold-soft" />
            Special Date
          </button>
        </div>
      </div>

      {/* Special Dates Strip */}
      {specialDates.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-[11px] uppercase tracking-[0.22em] text-gold">
            Special Dates
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {specialDates.map((sd) => (
              <div
                key={sd.id}
                className="glass-panel-gold group flex items-start justify-between gap-3 rounded-2xl p-4"
              >
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-gold-soft">
                    {formatDate(`${sd.date}T12:00:00`)}
                  </p>
                  <p className="mt-1 font-display text-xl text-cream">{sd.title}</p>
                  {sd.note && (
                    <p className="mt-1 text-xs text-cream-muted">{sd.note}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => deleteSpecialDate(sd.id)}
                  aria-label="Remove special date"
                  className="rounded-lg p-1.5 text-stone-warm opacity-60 transition hover:bg-burgundy/60 hover:text-rose-soft hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Chronological Groups */}
      {grouped.length === 0 ? (
        <div className="glass-panel flex flex-col items-center justify-center rounded-3xl px-6 py-20 text-center">
          <CalendarHeart className="h-9 w-9 text-gold/60" />
          <p className="mt-4 font-display text-2xl text-cream">
            Your timeline begins with the first memory
          </p>
          <p className="mt-1.5 text-sm text-cream-muted">
            Upload photos or videos, or mark an anniversary or trip date above.
          </p>
        </div>
      ) : (
        <div className="space-y-10 border-l border-gold/20 pl-5 sm:pl-8">
          {grouped.map((group) => (
            <motion.section
              key={group.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative space-y-4"
            >
              <span className="absolute -left-[25px] top-2.5 h-2.5 w-2.5 rounded-full border border-gold bg-obsidian sm:-left-[37px]" />
              <div className="flex items-baseline justify-between">
                <h2 className="font-display text-3xl font-light text-cream">
                  {group.label}
                </h2>
                <span className="text-xs text-stone-warm">
                  {group.items.length}{" "}
                  {group.items.length === 1 ? "memory" : "memories"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                {group.items.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setLightboxList(group.items);
                      setLightboxIndex(idx);
                    }}
                    className="group relative aspect-square overflow-hidden rounded-xl border border-cream/8 bg-velvet transition hover:border-gold/40"
                  >
                    <img
                      src={item.thumbnailUrl}
                      alt={item.fileName}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    {item.mediaType === "video" && (
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10px] text-cream backdrop-blur">
                        <Play className="h-2.5 w-2.5 fill-cream" />
                        {formatDuration(item.durationSeconds)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </motion.section>
          ))}
        </div>
      )}

      {/* Add Special Date Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div
            onClick={() => !busy && setShowAdd(false)}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
          />
          <form
            onSubmit={addSpecialDate}
            className="glass-panel-gold relative z-10 w-full max-w-md rounded-2xl p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl text-cream">Add Special Date</h2>
              <button type="button" onClick={() => setShowAdd(false)}>
                <X className="h-4 w-4 text-stone-warm" />
              </button>
            </div>
            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-[11px] uppercase tracking-[0.18em] text-cream-muted">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. First Anniversary"
                  className="input-editorial w-full rounded-xl px-4 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[11px] uppercase tracking-[0.18em] text-cream-muted">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="input-editorial w-full rounded-xl px-4 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[11px] uppercase tracking-[0.18em] text-cream-muted">
                  Note (optional)
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Where we went, what we felt..."
                  className="input-editorial w-full rounded-xl px-4 py-2.5 text-sm"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="btn-secondary rounded-xl px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="btn-primary rounded-xl px-5 py-2 text-sm font-medium"
              >
                Save Date
              </button>
            </div>
          </form>
        </div>
      )}

      <MediaLightbox
        items={lightboxList}
        activeIndex={lightboxIndex}
        albums={albums}
        onClose={() => setLightboxIndex(null)}
        onIndexChange={setLightboxIndex}
        onItemUpdated={(updated) => {
          setMedia((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
          setLightboxList((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        }}
        onItemDeleted={(id) => {
          setMedia((prev) => prev.filter((m) => m.id !== id));
          setLightboxList((prev) => prev.filter((m) => m.id !== id));
          setLightboxIndex(null);
        }}
      />
    </div>
  );
}
