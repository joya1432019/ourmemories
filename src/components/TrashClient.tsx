"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import { Clock, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import type { TrashedMediaItem } from "@/types/api";
import { formatBytes, formatDate } from "@/lib/format";
import { useToast } from "./ToastProvider";

export function TrashClient({
  initialItems,
}: {
  initialItems: TrashedMediaItem[];
}) {
  const { toast } = useToast();
  const [items, setItems] = useState(initialItems);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const handleRestore = async (item: TrashedMediaItem) => {
    setRestoringId(item.id);
    try {
      const res = await fetch(`/api/media/${item.id}/restore`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to restore memory.");
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      toast(`Restored "${item.fileName}" to your library`);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to restore memory",
        "error"
      );
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] uppercase tracking-[0.24em] text-gold">
            30-Day Safety Net
          </p>
          <h1 className="mt-2 font-display text-4xl font-light tracking-wide text-cream sm:text-5xl">
            Trash &amp; Recovery
          </h1>
          <p className="mt-1.5 text-sm text-cream-muted">
            Deleted memories stay in Google Drive Trash for 30 days. Restore any
            item back into your shared library with one tap.
          </p>
        </div>

        <Link
          href="/gallery"
          className="btn-secondary inline-flex w-fit items-center gap-2 rounded-full px-5 py-2.5 text-xs font-medium"
        >
          Back to Gallery
        </Link>
      </div>

      <div className="glass-panel flex items-start gap-3 rounded-2xl px-4 py-3.5 text-xs text-cream-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
        <p>
          For your protection, Our Memories never permanently deletes files from
          Google Drive. Items expire naturally after 30 days inside Drive Trash.
        </p>
      </div>

      {items.length === 0 ? (
        <div className="glass-panel flex flex-col items-center justify-center rounded-3xl px-6 py-20 text-center">
          <Trash2 className="h-9 w-9 text-gold/55" />
          <p className="mt-4 font-display text-2xl text-cream">Trash is empty</p>
          <p className="mt-1.5 max-w-sm text-sm text-cream-muted">
            Any photo or video you remove from your gallery will rest here safely
            for 30 days before expiring.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, idx) => (
            <motion.article
              key={item.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: Math.min(idx * 0.03, 0.25) }}
              className="glass-panel flex gap-3.5 overflow-hidden rounded-2xl p-3.5"
            >
              <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-cream/8 bg-obsidian">
                <img
                  src={item.thumbnailUrl}
                  alt={item.fileName}
                  loading="lazy"
                  className="h-full w-full object-cover opacity-70 grayscale-[35%]"
                />
              </div>

              <div className="flex min-w-0 flex-1 flex-col justify-between">
                <div className="min-w-0">
                  <p className="truncate font-display text-lg text-cream">
                    {item.fileName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-stone-warm tabular-nums">
                    {formatBytes(item.fileSize)} · {formatDate(item.deletedAt)}
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-rose-soft">
                    <Clock className="h-3 w-3" />
                    {item.daysRemaining} day{item.daysRemaining === 1 ? "" : "s"} left
                  </p>
                </div>

                <button
                  type="button"
                  disabled={restoringId === item.id}
                  onClick={() => void handleRestore(item)}
                  className="btn-primary mt-2.5 inline-flex w-fit items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-gold-soft" />
                  {restoringId === item.id ? "Restoring..." : "Restore"}
                </button>
              </div>
            </motion.article>
          ))}
        </div>
      )}
    </div>
  );
}
