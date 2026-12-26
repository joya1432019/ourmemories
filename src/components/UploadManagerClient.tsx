"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Film,
  Image as ImageIcon,
  RotateCcw,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import type { AlbumSummary } from "@/types/api";
import { formatBytes } from "@/lib/format";
import {
  extractMediaMeta,
  uploadChunkWithProgress,
} from "@/lib/media-client";
import { useToast } from "./ToastProvider";

type UploadStatus =
  | "queued"
  | "preparing"
  | "uploading"
  | "finalizing"
  | "completed"
  | "failed"
  | "cancelled";

interface UploadTask {
  localId: string;
  file: File;
  mediaType: "photo" | "video";
  status: UploadStatus;
  progress: number; // 0-100
  bytesUploaded: number;
  uploadId: string | null;
  chunkSize: number;
  error: string | null;
  mediaId: string | null;
  albumId: string | null;
  previewUrl: string | null;
}

const DEFAULT_CHUNK_SIZE = 3 * 1024 * 1024;
const ACCEPT_ATTR =
  "image/jpeg,image/png,image/webp,image/heic,image/heif,video/mp4,video/quicktime,video/webm,video/x-m4v,video/x-matroska,video/avi,video/3gpp,.jpg,.jpeg,.png,.webp,.heic,.heif,.mp4,.mov,.webm,.m4v,.mkv,.avi,.3gp";

export function UploadManagerClient({
  albums,
  driveConnected,
  canManageStorage = false,
  ownerEmail = null,
}: {
  albums: AlbumSummary[];
  driveConnected: boolean;
  canManageStorage?: boolean;
  ownerEmail?: string | null;
}) {
  const { toast } = useToast();
  const [tasks, setTasks] = useState<UploadTask[]>([]);
  const [selectedAlbumId, setSelectedAlbumId] = useState<string>("");
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const controllersRef = useRef<Map<string, AbortController>>(new Map());
  const pendingQueueRef = useRef<UploadTask[]>([]);
  const activeCountRef = useRef(0);
  const drainQueueRef = useRef<() => void>(() => {});
  const MAX_CONCURRENT_UPLOADS = 3;

  const patchTask = useCallback((localId: string, patch: Partial<UploadTask>) => {
    setTasks((prev) =>
      prev.map((t) => (t.localId === localId ? { ...t, ...patch } : t))
    );
  }, []);

  const runTask = useCallback(
    async (task: UploadTask, resumeOnly: boolean) => {
      const controller = new AbortController();
      controllersRef.current.set(task.localId, controller);

      try {
        patchTask(task.localId, { status: "preparing", error: null });

        let uploadId = task.uploadId;
        let chunkSize = task.chunkSize || DEFAULT_CHUNK_SIZE;
        let offset = 0;

        // Always extract client metadata (lightweight for photos/videos)
        const meta = await extractMediaMeta(task.file);

        // If retrying an existing resumable session, ask backend how many bytes Google Drive committed
        if (resumeOnly && uploadId) {
          const statusRes = await fetch(`/api/uploads/${uploadId}/status`, {
            signal: controller.signal,
          });
          if (statusRes.ok) {
            const st = (await statusRes.json()) as {
              status: string;
              bytesCommitted: number;
              expired: boolean;
              mediaId?: string;
            };
            if (st.status === "completed") {
              patchTask(task.localId, {
                status: "completed",
                progress: 100,
                bytesUploaded: task.file.size,
                mediaId: st.mediaId ?? null,
              });
              return;
            }
            if (!st.expired && st.bytesCommitted >= 0) {
              offset = st.bytesCommitted;
            } else {
              uploadId = null;
            }
          } else {
            uploadId = null;
          }
        }

        // Initiate new Drive resumable upload session if needed
        if (!uploadId) {
          const initRes = await fetch("/api/uploads/init", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              fileName: task.file.name,
              mimeType: task.file.type || "application/octet-stream",
              fileSize: task.file.size,
              albumId: task.albumId || null,
              capturedAt: meta.capturedAt,
              width: meta.width,
              height: meta.height,
              durationSeconds: meta.durationSeconds,
            }),
          });
          const initData = (await initRes.json().catch(() => ({}))) as {
            uploadId?: string;
            chunkSize?: number;
            error?: string;
          };
          if (!initRes.ok || !initData.uploadId) {
            throw new Error(initData.error || "Unable to start upload session.");
          }
          uploadId = initData.uploadId;
          chunkSize = initData.chunkSize || DEFAULT_CHUNK_SIZE;
          patchTask(task.localId, { uploadId, chunkSize });
        }

        patchTask(task.localId, {
          status: "uploading",
          bytesUploaded: offset,
          progress: Math.min(99, Math.round((offset / task.file.size) * 100)),
        });

        // Stream chunks sequentially (each chunk is a multiple of 256 KiB and < Vercel 4.5 MB limit)
        let mediaId: string | null = null;
        while (offset < task.file.size) {
          const endExclusive = Math.min(offset + chunkSize, task.file.size);
          const chunk = task.file.slice(offset, endExclusive);
          const endInclusive = endExclusive - 1;

          const { status, json } = await uploadChunkWithProgress({
            url: `/api/uploads/${uploadId}/chunk`,
            chunk,
            start: offset,
            end: endInclusive,
            total: task.file.size,
            mimeType: task.file.type || "application/octet-stream",
            signal: controller.signal,
            onProgress: (loadedInChunk) => {
              const totalSent = Math.min(task.file.size, offset + loadedInChunk);
              patchTask(task.localId, {
                bytesUploaded: totalSent,
                progress: Math.min(99, Math.round((totalSent / task.file.size) * 100)),
              });
            },
          });

          if (status >= 400) {
            throw new Error(json.error || `Upload interrupted (HTTP ${status}).`);
          }

          if (json.completed) {
            mediaId = json.mediaId ?? null;
            offset = task.file.size;
            break;
          }

          offset =
            typeof json.bytesCommitted === "number" && json.bytesCommitted > offset
              ? json.bytesCommitted
              : endExclusive;

          patchTask(task.localId, {
            bytesUploaded: offset,
            progress: Math.min(99, Math.round((offset / task.file.size) * 100)),
          });
        }

        // Upload generated thumbnail privately to OUR_MEMORIES_STORAGE/Thumbnails/
        if (meta.thumbnailBlob && meta.thumbnailMime && uploadId) {
          patchTask(task.localId, { status: "finalizing" });
          await fetch(`/api/uploads/${uploadId}/thumbnail`, {
            method: "POST",
            headers: { "Content-Type": meta.thumbnailMime },
            body: meta.thumbnailBlob,
            signal: controller.signal,
          }).catch(() => undefined); // Non-fatal; main file is already safely in Drive
        }

        patchTask(task.localId, {
          status: "completed",
          progress: 100,
          bytesUploaded: task.file.size,
          mediaId,
          error: null,
        });
        toast(`Saved "${task.file.name}" to vault`);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          patchTask(task.localId, { status: "cancelled", error: "Cancelled by user." });
        } else {
          patchTask(task.localId, {
            status: "failed",
            error:
              err instanceof Error
                ? err.message
                : "Upload interrupted. Click Retry to resume.",
          });
        }
      } finally {
        controllersRef.current.delete(task.localId);
      }
    },
    [patchTask, toast]
  );

  const drainQueue = useCallback(() => {
    while (
      activeCountRef.current < MAX_CONCURRENT_UPLOADS &&
      pendingQueueRef.current.length > 0
    ) {
      const next = pendingQueueRef.current.shift();
      if (!next) break;
      activeCountRef.current += 1;
      void runTask(next, false).finally(() => {
        activeCountRef.current = Math.max(0, activeCountRef.current - 1);
        drainQueueRef.current();
      });
    }
  }, [runTask]);

  useEffect(() => {
    drainQueueRef.current = drainQueue;
  }, [drainQueue]);

  const enqueueFiles = (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const newTasks: UploadTask[] = incoming.map((file) => {
      const isVideo =
        file.type.startsWith("video/") ||
        /\.(mp4|mov|webm|m4v|mkv|avi|3gp)$/i.test(file.name);
      return {
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        file,
        mediaType: isVideo ? "video" : "photo",
        status: "queued",
        progress: 0,
        bytesUploaded: 0,
        uploadId: null,
        chunkSize: DEFAULT_CHUNK_SIZE,
        error: null,
        mediaId: null,
        albumId: selectedAlbumId || null,
        previewUrl: isVideo ? null : URL.createObjectURL(file),
      };
    });

    setTasks((prev) => [...newTasks, ...prev]);
    pendingQueueRef.current.push(...newTasks);
    drainQueue();
  };

  const cancelTask = async (task: UploadTask) => {
    pendingQueueRef.current = pendingQueueRef.current.filter(
      (t) => t.localId !== task.localId
    );
    controllersRef.current.get(task.localId)?.abort();
    if (task.uploadId) {
      await fetch(`/api/uploads/${task.uploadId}`, { method: "DELETE" }).catch(
        () => undefined
      );
    }
    patchTask(task.localId, { status: "cancelled", error: "Upload cancelled." });
  };

  const retryTask = (task: UploadTask) => {
    void runTask(task, Boolean(task.uploadId));
  };

  const clearCompleted = () => {
    setTasks((prev) => {
      for (const t of prev) {
        if ((t.status === "completed" || t.status === "cancelled") && t.previewUrl) {
          URL.revokeObjectURL(t.previewUrl);
        }
      }
      return prev.filter((t) => t.status !== "completed" && t.status !== "cancelled");
    });
  };

  const completedCount = tasks.filter((t) => t.status === "completed").length;
  const activeCount = tasks.filter(
    (t) => t.status === "preparing" || t.status === "uploading" || t.status === "finalizing"
  ).length;
  const failedCount = tasks.filter((t) => t.status === "failed").length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] uppercase tracking-[0.24em] text-gold">
            Resumable Cloud Transfer
          </p>
          <h1 className="mt-2 font-display text-4xl font-light tracking-wide text-cream sm:text-5xl">
            Upload Manager
          </h1>
          <p className="mt-1.5 text-sm text-cream-muted">
            Chunked 3 MiB resumable uploads straight into your private Google Drive folder.
          </p>
        </div>

        {albums.length > 0 && (
          <div className="flex items-center gap-2.5">
            <label
              htmlFor="upload-album"
              className="text-xs uppercase tracking-[0.14em] text-stone-warm"
            >
              Album
            </label>
            <select
              id="upload-album"
              value={selectedAlbumId}
              onChange={(e) => setSelectedAlbumId(e.target.value)}
              className="input-editorial rounded-xl px-3.5 py-2 text-xs"
            >
              <option value="">No album (library only)</option>
              {albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {!driveConnected && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-gold/30 bg-burgundy-deep/60 px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 shrink-0 text-gold" />
            <p className="text-sm text-cream">
              {canManageStorage
                ? `Shared vault awaits one-time authorization with ${ownerEmail ?? "the owner Google account"}. Neither user will need to connect again.`
                : "Shared Google Drive storage is awaiting one-time setup by the vault owner. You never need to connect your personal Google account."}
            </p>
          </div>
          {canManageStorage && (
            <Link
              href="/settings"
              className="btn-secondary shrink-0 rounded-xl px-4 py-2 text-xs font-medium text-gold-soft"
            >
              Authorize in Settings
            </Link>
          )}
        </div>
      )}

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files?.length) enqueueFiles(e.dataTransfer.files);
        }}
        className={`glass-panel flex flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-16 text-center transition ${
          dragging
            ? "border-gold bg-burgundy-deep/45"
            : "border-cream/14 hover:border-gold/40"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT_ATTR}
          onChange={(e) => {
            if (e.target.files?.length) enqueueFiles(e.target.files);
            e.target.value = "";
          }}
          className="hidden"
        />

        <div className="flex h-16 w-16 items-center justify-center rounded-full border border-gold/30 bg-burgundy-deep/55">
          <UploadCloud className="h-8 w-8 text-gold" />
        </div>
        <h2 className="mt-5 font-display text-3xl font-light text-cream">
          Drop photos &amp; videos here
        </h2>
        <p className="mt-2 max-w-md text-xs leading-relaxed text-cream-muted">
          Supports JPG, PNG, WEBP, HEIC, MP4, MOV, WEBM, and M4V. Large videos
          upload in resilient resumable chunks with pause/cancel and retry recovery.
        </p>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="btn-primary mt-6 rounded-full px-7 py-3 text-sm font-medium tracking-wide"
        >
          Select Files from Device
        </button>
      </div>

      {/* Queue Summary */}
      {tasks.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs text-cream-muted">
              <span>{activeCount} active</span>
              <span className="text-gold-soft">{completedCount} completed</span>
              {failedCount > 0 && (
                <span className="text-rose-soft">{failedCount} failed</span>
              )}
            </div>
            {(completedCount > 0 || tasks.some((t) => t.status === "cancelled")) && (
              <button
                type="button"
                onClick={clearCompleted}
                className="text-xs text-stone-warm transition hover:text-cream"
              >
                Clear finished
              </button>
            )}
          </div>

          <div className="space-y-3">
            {tasks.map((task) => (
              <div
                key={task.localId}
                className="glass-panel rounded-2xl p-4 sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-cream/10 bg-obsidian/70 text-gold">
                      {task.previewUrl ? (
                        <img
                          src={task.previewUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : task.mediaType === "video" ? (
                        <Film className="h-5 w-5" />
                      ) : (
                        <ImageIcon className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-cream">
                        {task.file.name}
                      </p>
                      <p className="mt-0.5 text-xs text-stone-warm">
                        {formatBytes(task.bytesUploaded)} / {formatBytes(task.file.size)} ·{" "}
                        <span className="capitalize">
                          {task.status === "finalizing"
                            ? "Saving thumbnail..."
                            : task.status}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {task.status === "completed" && (
                      <CheckCircle2 className="h-5 w-5 text-gold" />
                    )}
                    {task.status === "failed" && (
                      <button
                        type="button"
                        onClick={() => retryTask(task)}
                        className="inline-flex items-center gap-1 rounded-lg border border-gold/35 bg-gold/10 px-2.5 py-1.5 text-xs text-gold-soft transition hover:bg-gold/20"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Retry
                      </button>
                    )}
                    {(task.status === "uploading" ||
                      task.status === "preparing" ||
                      task.status === "queued") && (
                      <button
                        type="button"
                        onClick={() => cancelTask(task)}
                        aria-label="Cancel upload"
                        className="rounded-lg border border-cream/10 p-1.5 text-cream-muted transition hover:border-rose-muted/40 hover:text-rose-soft"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                    {(task.status === "failed" || task.status === "cancelled") && (
                      <button
                        type="button"
                        onClick={() => {
                          if (task.previewUrl) URL.revokeObjectURL(task.previewUrl);
                          setTasks((prev) =>
                            prev.filter((t) => t.localId !== task.localId)
                          );
                        }}
                        aria-label="Dismiss"
                        className="rounded-lg p-1.5 text-stone-warm hover:text-cream"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-3.5 h-1.5 overflow-hidden rounded-full bg-cream/8">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      task.status === "failed"
                        ? "bg-rose-muted"
                        : task.status === "completed"
                        ? "bg-gold"
                        : "bg-gradient-to-r from-burgundy-glow via-rose-muted to-gold"
                    }`}
                    style={{ width: `${task.progress}%` }}
                  />
                </div>

                {task.error && (
                  <p className="mt-2.5 text-xs text-rose-soft">{task.error}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
