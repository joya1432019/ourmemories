"use client";

import { Suspense, useEffect, useRef } from "react";
import { motion } from "motion/react";
import { Film, Image as ImageIcon, RotateCcw, X } from "lucide-react";
import type { AlbumSummary, DriveStatusPayload } from "@/types/api";
import { formatBytes, plural } from "@/lib/format";
import { ALL_ALLOWED_MIMES } from "@/lib/media-formats";
import { DriveNotice } from "./DriveNotice";
import { useUploads, type UploadTask } from "./UploadProvider";

const ACCEPT = [...Object.keys(ALL_ALLOWED_MIMES), ...Object.values(ALL_ALLOWED_MIMES).flat()].join(",");

export function UploadManagerClient({
  albums,
  drive,
  initialAlbumId,
}: {
  albums: AlbumSummary[];
  drive: Promise<DriveStatusPayload>;
  initialAlbumId: string | null;
}) {
  const uploads = useUploads();
  const { tasks, active, failed, progress, limits, albumId, setAlbumId, addFiles } = uploads;
  const input = useRef<HTMLInputElement>(null);
  const settled = tasks.some((t) => t.status === "done" || t.status === "rejected");

  useEffect(() => {
    if (initialAlbumId) setAlbumId(initialAlbumId);
  }, [initialAlbumId, setAlbumId]);

  return (
    <div className="page max-w-5xl">
      <h1 className="t-title mb-8">Add memories</h1>
      <Suspense fallback={null}>
        <div className="mb-6 empty:hidden">
          <DriveNotice status={drive} />
        </div>
      </Suspense>

      {/* Dropping works on the whole window; see DropAnywhere in UploadProvider. */}
      <section className="rounded-xl bg-surface px-6 py-14 text-center sm:py-20">
        <p className="t-title hidden sm:block">Drop photos and videos here</p>
        <p className="t-heading sm:hidden">Choose from your phone</p>
        <p className="mx-auto mt-3 max-w-md text-ink-2">
          They’re saved in original quality. You can keep browsing while they upload, as long as
          this tab stays open.
        </p>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          accept={ACCEPT}
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files, albumId);
            e.target.value = "";
          }}
        />
        <div className="mx-auto mt-8 flex max-w-md flex-col justify-center gap-2 sm:flex-row">
          <button type="button" className="btn btn-primary min-h-11 px-6" onClick={() => input.current?.click()}>
            Choose files
          </button>
          {albums.length > 0 && (
            <select
              aria-label="Add to album"
              className="field sm:w-56"
              value={albumId ?? ""}
              onChange={(e) => setAlbumId(e.target.value || null)}
            >
              <option value="">No album</option>
              {albums.map((album) => (
                <option key={album.id} value={album.id}>
                  Into {album.name}
                </option>
              ))}
            </select>
          )}
        </div>
        <p className="mx-auto mt-6 max-w-md text-sm text-ink-3">
          JPG, PNG, WebP and HEIC up to {formatBytes(limits.maxImageBytes)}. MP4, MOV, WebM, MKV, AVI
          and 3GP up to {formatBytes(limits.maxVideoBytes)}.
        </p>
      </section>

      {tasks.length > 0 && (
        <section className="mt-10" aria-label="Uploads">
          <div className="flex min-h-10 items-center justify-between gap-4">
            <h2 className="t-heading" aria-live="polite">
              {active
                ? `Uploading, ${plural(active, "file")} to go`
                : failed
                  ? `${plural(failed, "file")} didn’t make it`
                  : "All done"}
            </h2>
            {settled && (
              <button type="button" className="btn btn-quiet" onClick={uploads.clearFinished}>
                Clear finished
              </button>
            )}
          </div>
          {active > 0 && (
            <div
              role="progressbar"
              aria-label="All uploads"
              aria-valuenow={Math.round(progress * 100)}
              className="mt-4 h-[3px] overflow-hidden rounded-full bg-ink/12"
            >
              <div
                className="h-full rounded-full bg-champagne transition-[width] duration-300"
                style={{ width: `${progress * 100}%` }}
              />
            </div>
          )}
          <ul className="mt-5">
            {tasks.map((task) => (
              <UploadRow key={task.id} task={task} onCancel={uploads.cancel} onRetry={uploads.retry} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const STATUS_TEXT: Partial<Record<UploadTask["status"], string>> = {
  queued: "Waiting",
  preparing: "Getting ready",
  finalizing: "Finishing",
  done: "Saved",
};

function UploadRow({
  task,
  onCancel,
  onRetry,
}: {
  task: UploadTask;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
}) {
  const percent = Math.min(99, Math.round((task.sent / task.size) * 100));
  const Icon = task.isVideo ? Film : ImageIcon;
  const done = task.status === "done";

  return (
    <li className="flex items-center gap-4 py-2.5">
      <span className="relative grid size-13 shrink-0 place-items-center overflow-hidden rounded-[3px] bg-surface text-ink-3">
        {task.previewUrl ? (
          <img src={task.previewUrl} alt="" className="size-full object-cover" />
        ) : (
          <Icon className="size-5" strokeWidth={1.5} />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate">{task.name}</p>
        {task.error ? (
          <p className="text-sm text-wine-ink">{task.error}</p>
        ) : (
          <p className="text-sm tabular-nums text-ink-3">
            {task.status === "uploading"
              ? `${percent}% of ${formatBytes(task.size)}`
              : `${STATUS_TEXT[task.status]}, ${formatBytes(task.size)}`}
          </p>
        )}
        {task.status === "uploading" && (
          <div className="mt-1.5 h-[2px] overflow-hidden rounded-full bg-ink/12">
            <div className="h-full bg-ink transition-[width] duration-200" style={{ width: `${percent}%` }} />
          </div>
        )}
      </div>
      {done ? (
        <svg viewBox="0 0 24 24" className="mr-2 size-6 text-champagne" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <motion.path
            d="M5 12.5 10 17.5 19.5 7"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
          />
        </svg>
      ) : (
        <div className="flex">
          {task.status === "failed" && (
            <button type="button" className="btn btn-quiet" onClick={() => onRetry(task.id)}>
              <RotateCcw className="size-4" />
              Try again
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            aria-label={`${task.error ? "Dismiss" : "Cancel"} ${task.name}`}
            onClick={() => onCancel(task.id)}
          >
            <X className="size-5" />
          </button>
        </div>
      )}
    </li>
  );
}
