"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, X } from "lucide-react";
import { errorMessage } from "@/lib/api-client";
import { plural } from "@/lib/format";
import { publishMedia } from "@/lib/media-bus";
import {
  mimeTypeOf,
  RejectedFileError,
  rejectReason,
  uploadFile,
  type UploadJob,
  type UploadLimits,
} from "@/lib/upload-file";
import { useToast } from "./ToastProvider";

export interface UploadTask {
  id: string;
  name: string;
  size: number;
  isVideo: boolean;
  status: "queued" | "preparing" | "uploading" | "finalizing" | "done" | "failed" | "rejected";
  sent: number;
  error: string | null;
  previewUrl: string | null;
}

const CONCURRENT = 3;
const isActive = (t: UploadTask) =>
  ["queued", "preparing", "uploading", "finalizing"].includes(t.status);

interface UploadContextValue {
  tasks: UploadTask[];
  active: number;
  failed: number;
  /** 0 to 1 across everything not rejected. */
  progress: number;
  limits: UploadLimits;
  /** Where new files go when no album page is open. */
  albumId: string | null;
  setAlbumId: (id: string | null) => void;
  addFiles: (files: Iterable<File>, albumId?: string | null) => void;
  cancel: (id: string) => void;
  retry: (id: string) => void;
  clearFinished: () => void;
}

const UploadContext = createContext<UploadContextValue | null>(null);

export function useUploads() {
  return useContext(UploadContext)!;
}

/** Lives in the app shell, so uploads carry on while you look at something else. */
export function UploadProvider({
  limits,
  children,
}: {
  limits: UploadLimits;
  children: React.ReactNode;
}) {
  const toast = useToast();
  const [tasks, setTasks] = useState<UploadTask[]>([]);
  const [albumId, setAlbumId] = useState<string | null>(null);
  const jobs = useRef(new Map<string, UploadJob & { controller?: AbortController }>());
  const queue = useRef<string[]>([]);
  const running = useRef(0);
  const saved = useRef(0);

  const patch = useCallback((id: string, change: Partial<UploadTask>) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...change } : t)));
  }, []);

  const run = useCallback(
    async (id: string) => {
      const job = jobs.current.get(id);
      if (!job) return;
      const controller = new AbortController();
      job.controller = controller;
      patch(id, { status: "preparing", error: null });
      try {
        await uploadFile(job, controller.signal, ({ thumbnail, ...change }) =>
          patch(id, {
            ...change,
            ...(thumbnail && { previewUrl: URL.createObjectURL(thumbnail) }),
          })
        );
        jobs.current.delete(id);
        saved.current += 1;
        patch(id, { status: "done", sent: job.file.size });
        publishMedia({ kind: "added" });
      } catch (err) {
        if (controller.signal.aborted) return;
        const rejected = err instanceof RejectedFileError;
        if (rejected) jobs.current.delete(id);
        patch(id, { status: rejected ? "rejected" : "failed", error: errorMessage(err) });
      }
    },
    [patch]
  );

  const drain = useCallback(() => {
    const work = async () => {
      running.current += 1;
      for (let id = queue.current.shift(); id; id = queue.current.shift()) await run(id);
      running.current -= 1;
      if (running.current === 0 && saved.current) {
        toast(`${plural(saved.current, "memory", "memories")} saved`);
        saved.current = 0;
      }
    };
    while (running.current < CONCURRENT && queue.current.length) void work();
  }, [run, toast]);

  const addFiles = useCallback(
    (files: Iterable<File>, target: string | null = null) => {
      const added = [...files].map((file): UploadTask => {
        const id = crypto.randomUUID();
        const error = rejectReason(file, limits);
        const mimeType = mimeTypeOf(file);
        if (!error && mimeType) {
          jobs.current.set(id, { file, mimeType, albumId: target });
          queue.current.push(id);
        }
        return {
          id,
          name: file.name,
          size: file.size,
          isVideo: mimeType?.startsWith("video/") ?? false,
          status: error ? "rejected" : "queued",
          sent: 0,
          error,
          previewUrl: null,
        };
      });
      const rejected = added.filter((t) => t.status === "rejected").length;
      if (rejected) toast(`${plural(rejected, "file")} can’t be uploaded`, "error");
      setTasks((prev) => [...added, ...prev]);
      drain();
    },
    [drain, limits, toast]
  );

  const drop = useCallback((match: (t: UploadTask) => boolean) => {
    setTasks((prev) => {
      for (const t of prev) if (match(t) && t.previewUrl) URL.revokeObjectURL(t.previewUrl);
      return prev.filter((t) => !match(t));
    });
  }, []);

  const cancel = useCallback(
    (id: string) => {
      const job = jobs.current.get(id);
      queue.current = queue.current.filter((q) => q !== id);
      job?.controller?.abort();
      jobs.current.delete(id);
      // Tells the server to drop the half-finished file; if this fails it expires within a day.
      if (job?.uploadId) {
        void fetch(`/api/uploads/${job.uploadId}`, { method: "DELETE" }).catch(() => undefined);
      }
      drop((t) => t.id === id);
    },
    [drop]
  );

  const retry = useCallback(
    (id: string) => {
      patch(id, { status: "queued", error: null });
      queue.current.push(id);
      drain();
    },
    [drain, patch]
  );

  const active = tasks.filter(isActive).length;
  const failed = tasks.filter((t) => t.status === "failed").length;
  const counted = tasks.filter((t) => t.status !== "rejected");
  const total = counted.reduce((sum, t) => sum + t.size, 0);
  const progress = total ? counted.reduce((sum, t) => sum + t.sent, 0) / total : 0;

  useEffect(() => {
    if (!active) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [active]);

  const value = useMemo(
    () => ({
      tasks,
      active,
      failed,
      progress,
      limits,
      albumId,
      setAlbumId,
      addFiles,
      cancel,
      retry,
      clearFinished: () => drop((t) => t.status === "done" || t.status === "rejected"),
    }),
    [tasks, active, failed, progress, limits, albumId, addFiles, cancel, retry, drop]
  );

  return (
    <UploadContext.Provider value={value}>
      {children}
      <DropAnywhere />
      <UploadTray />
    </UploadContext.Provider>
  );
}

/** Files dropped on any page start uploading; on an album page they go into that album. */
function DropAnywhere() {
  const { addFiles, albumId } = useUploads();
  const pathname = usePathname();
  const pageAlbum = /^\/albums\/([^/]+)/.exec(pathname)?.[1];
  const [over, setOver] = useState(false);

  const onDrag = useEffectEvent((e: DragEvent) => {
    if (!e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    if (e.type === "dragover") setOver(true);
    // relatedTarget is null only when the pointer leaves the window itself.
    if (e.type === "dragleave" && !e.relatedTarget) setOver(false);
    if (e.type === "drop") {
      setOver(false);
      addFiles(e.dataTransfer.files, pageAlbum ?? (pathname === "/upload" ? albumId : null));
    }
  });
  useEffect(() => {
    const events = ["dragover", "dragleave", "drop"] as const;
    for (const name of events) window.addEventListener(name, onDrag);
    return () => {
      for (const name of events) window.removeEventListener(name, onDrag);
    };
  }, []);

  return (
    over && (
      <div className="on-dark page-in pointer-events-none fixed inset-0 z-[60] grid place-items-center bg-[#0d0914]/88 text-ink">
        <p className="t-title">{pageAlbum ? "Drop to add to this album" : "Drop to add to our memories"}</p>
      </div>
    )
  );
}

function UploadTray() {
  const { active, failed, progress } = useUploads();
  const onUploadPage = usePathname() === "/upload";
  const [dismissedAt, setDismissedAt] = useState(0);
  // A dismissed failure notice returns only when the number of failures changes.
  const visible = !onUploadPage && (active > 0 || (failed > 0 && failed !== dismissedAt));

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 flex items-center overflow-hidden rounded-xl bg-raised pr-1 shadow-2xl lg:bottom-6 lg:right-6"
        >
          <Link href="/upload" className="flex items-center gap-3 py-2.5 pl-3 pr-3 text-sm">
            <ProgressRing value={active ? progress : 1} />
            {active ? `Uploading ${plural(active, "file")}` : `${plural(failed, "upload")} didn’t finish`}
          </Link>
          {!active && (
            <button
              type="button"
              className="icon-btn"
              aria-label="Dismiss"
              onClick={() => setDismissedAt(failed)}
            >
              <X className="size-4" />
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ProgressRing({ value }: { value: number }) {
  return (
    <span className="relative grid size-8 place-items-center">
      <svg viewBox="0 0 32 32" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="2">
        <circle cx="16" cy="16" r="14" className="stroke-ink/15" />
        <circle
          cx="16"
          cy="16"
          r="14"
          pathLength={1}
          strokeDasharray={`${value} 1`}
          className="stroke-champagne transition-[stroke-dasharray] duration-300"
        />
      </svg>
      <ArrowUp className="size-3.5" />
    </span>
  );
}
