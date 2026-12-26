"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  CalendarHeart,
  Film,
  FolderHeart,
  Images,
  LayoutDashboard,
  Play,
  Search,
  Settings,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { MediaItem } from "@/types/api";
import { formatDate } from "@/lib/format";

const QUICK_ROUTES = [
  { href: "/dashboard", label: "Sanctuary Dashboard", icon: LayoutDashboard },
  { href: "/gallery", label: "Photo Gallery", icon: Images },
  { href: "/videos", label: "Video Library", icon: Film },
  { href: "/albums", label: "Albums", icon: FolderHeart },
  { href: "/timeline", label: "Timeline & Milestones", icon: CalendarHeart },
  { href: "/upload", label: "Upload Manager", icon: Upload },
  { href: "/trash", label: "Trash & Recovery", icon: Trash2 },
  { href: "/settings", label: "Settings & Vault", icon: Settings },
];

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MediaItem[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (!q) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/media?search=${encodeURIComponent(q)}&limit=8`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as { items: MediaItem[] };
          setResults(data.items ?? []);
        }
      } catch {
        // Ignore aborted searches
      } finally {
        setSearching(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const navigate = (href: string) => {
    onClose();
    setQuery("");
    setResults([]);
    router.push(href);
  };

  const filteredRoutes = query.trim()
    ? QUICK_ROUTES.filter((r) =>
        r.label.toLowerCase().includes(query.trim().toLowerCase())
      )
    : QUICK_ROUTES;

  const shownResults = query.trim() ? results : [];

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center px-3 pt-16 sm:pt-24"
          role="dialog"
          aria-modal="true"
          aria-label="Quick search and navigation"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/78 backdrop-blur-md"
          />

          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="glass-panel-gold relative z-10 flex max-h-[75vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-cream/10 px-5 py-4">
              <Search className="h-4 w-4 shrink-0 text-gold" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuery(val);
                  if (!val.trim()) setResults([]);
                }}
                placeholder="Search memories by name or jump anywhere..."
                className="w-full bg-transparent text-sm text-cream placeholder:text-stone-warm focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                aria-label="Close search"
                className="rounded-lg p-1.5 text-stone-warm transition hover:bg-cream/8 hover:text-cream"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-3">
              {query.trim() && (
                <div className="mb-3">
                  <p className="px-3 pb-1.5 text-[10px] font-medium uppercase tracking-[0.2em] text-gold">
                    {searching ? "Searching Vault..." : "Matching Memories"}
                  </p>
                  {shownResults.length === 0 && !searching ? (
                    <p className="px-3 py-3 text-xs text-stone-warm">
                      No matching photos or videos found.
                    </p>
                  ) : (
                    <div className="space-y-1">
                      {shownResults.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            navigate(
                              `${item.mediaType === "video" ? "/videos" : "/gallery"}?search=${encodeURIComponent(item.fileName)}`
                            )
                          }
                          className="flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition hover:bg-cream/8"
                        >
                          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-cream/10 bg-obsidian">
                            <img
                              src={item.thumbnailUrl}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                            {item.mediaType === "video" && (
                              <Play className="absolute bottom-1 right-1 h-2.5 w-2.5 fill-cream text-cream" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm text-cream">
                              {item.fileName}
                            </p>
                            <p className="text-[11px] text-stone-warm">
                              {formatDate(item.capturedAt || item.createdAt)} ·{" "}
                              {item.uploadedBy.displayName}
                            </p>
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-stone-warm" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <p className="px-3 pb-1.5 text-[10px] font-medium uppercase tracking-[0.2em] text-stone-warm">
                  Jump To
                </p>
                <div className="space-y-0.5">
                  {filteredRoutes.map((r) => {
                    const Icon = r.icon;
                    return (
                      <button
                        key={r.href}
                        type="button"
                        onClick={() => navigate(r.href)}
                        className="flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-left text-sm text-cream-muted transition hover:bg-burgundy-deep/55 hover:text-cream"
                      >
                        <span className="flex items-center gap-3">
                          <Icon className="h-4 w-4 text-gold/80" />
                          <span>{r.label}</span>
                        </span>
                        <ArrowUpRight className="h-3.5 w-3.5 text-stone-warm" />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="hidden items-center justify-between border-t border-cream/8 px-5 py-2.5 text-[10px] text-stone-warm sm:flex">
              <span>Press Esc to close</span>
              <span>⌘K / Ctrl+K anytime</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
