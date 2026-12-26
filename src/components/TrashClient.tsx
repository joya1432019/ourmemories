"use client";

import { useState } from "react";
import { Play, RotateCcw, Trash2 } from "lucide-react";
import type { TrashedMediaItem } from "@/types/api";
import { api, errorMessage } from "@/lib/api-client";
import { displayName, plural } from "@/lib/format";
import { ConfirmDialog } from "./Dialog";
import { EmptyState } from "./EmptyState";
import { useDates } from "./TimeZone";
import { useToast } from "./ToastProvider";

export function TrashClient({ initialItems }: { initialItems: TrashedMediaItem[] }) {
  const toast = useToast();
  const dates = useDates();
  const [items, setItems] = useState(initialItems);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [target, setTarget] = useState<TrashedMediaItem | null>(null);
  const [confirming, setConfirming] = useState(false);

  const act = async (item: TrashedMediaItem, request: () => Promise<unknown>, done: string) => {
    setBusyId(item.id);
    try {
      await request();
      setItems((prev) => prev.filter((m) => m.id !== item.id));
      toast(done);
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusyId(null);
      setConfirming(false);
    }
  };

  return (
    <div className="page max-w-5xl">
      <h1 className="t-title">Trash</h1>
      {items.length === 0 ? (
        <EmptyState title="Nothing in here">
          Photos and videos you delete wait here for 30 days, in case either of you changes your mind.
        </EmptyState>
      ) : (
        <>
          <p className="mt-4 max-w-prose text-ink-2">
            Google Drive removes these for good 30 days after they were deleted. Restored memories go
            back to the library and the albums they were in.
          </p>
          <ul className="mt-8">
            {items.map((item) => {
              const busy = busyId === item.id;
              return (
                <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3 sm:flex-nowrap">
                  <span className="relative size-18 shrink-0 overflow-hidden rounded-[3px] bg-surface">
                    <img src={item.thumbnailUrl} alt="" loading="lazy" className="size-full object-cover" />
                    {item.mediaType === "video" && (
                      <Play className="absolute inset-0 m-auto size-5 fill-white text-white drop-shadow" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate">{displayName(item.fileName)}</p>
                    <p className="text-sm text-ink-3">
                      Deleted {dates.date(item.deletedAt)}
                      <span className="block sm:inline">
                        <span className="hidden sm:inline">, </span>
                        {item.daysRemaining > 0 ? `${plural(item.daysRemaining, "day")} left` : "about to be removed"}
                      </span>
                    </p>
                  </div>
                  <div className="flex w-full gap-2 sm:w-auto [&>*]:flex-1">
                    <button
                      type="button"
                      className="btn btn-quiet"
                      disabled={busyId !== null}
                      onClick={() =>
                        void act(
                          item,
                          () => api(`/api/media/${item.id}/restore`, { method: "POST" }),
                          "Back in the library"
                        )
                      }
                    >
                      <RotateCcw className="size-4" />
                      {busy && !confirming ? "Restoring…" : "Restore"}
                    </button>
                    <button
                      type="button"
                      className="btn text-wine-ink hover:bg-ink/8"
                      disabled={busyId !== null}
                      onClick={() => {
                        setTarget(item);
                        setConfirming(true);
                      }}
                    >
                      <Trash2 className="size-4" />
                      Delete forever
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <ConfirmDialog
        open={confirming}
        title="Delete forever?"
        description={`“${target && displayName(target.fileName)}” will be erased from Google Drive for both of you. This can’t be undone.`}
        confirmLabel="Delete forever"
        loading={busyId !== null}
        onConfirm={() =>
          target &&
          void act(target, () => api(`/api/trash/${target.id}`, { method: "DELETE" }), "Deleted forever")
        }
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
