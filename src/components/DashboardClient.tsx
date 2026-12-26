"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  CalendarHeart,
  Clock,
  Cloud,
  Film,
  FolderHeart,
  HardDrive,
  Images,
  Play,
  Settings,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  ActivityItem,
  AlbumSummary,
  DriveStatusPayload,
  MediaItem,
  UploaderBreakdownItem,
} from "@/types/api";
import { formatBytes, formatDate, formatDuration, formatRelativeTime } from "@/lib/format";
import { MediaLightbox } from "./MediaLightbox";

interface DashboardClientProps {
  userName: string;
  initialStats: {
    totalPhotos: number;
    totalVideos: number;
    totalBytes: number;
    totalAlbums: number;
    trashCount: number;
    uploaderBreakdown: UploaderBreakdownItem[];
    primaryMilestone: { title: string; date: string } | null;
    onThisDay: MediaItem[];
    recentMedia: MediaItem[];
    featuredMedia: MediaItem[];
    recentActivity: ActivityItem[];
    drive: DriveStatusPayload;
  };
  albums: AlbumSummary[];
}

function daysSince(isoDate: string): number {
  const start = new Date(`${isoDate}T00:00:00`).getTime();
  const now = new Date().setHours(0, 0, 0, 0);
  return Math.max(0, Math.floor((now - start) / (24 * 60 * 60 * 1000)));
}

export function DashboardClient({
  userName,
  initialStats,
  albums,
}: DashboardClientProps) {
  const [recentMedia, setRecentMedia] = useState(initialStats.recentMedia);
  const [featuredMedia, setFeaturedMedia] = useState(initialStats.featuredMedia);
  const [lightboxList, setLightboxList] = useState<MediaItem[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [spotlightPaused, setSpotlightPaused] = useState(false);

  const driveQuota = initialStats.drive.quota;
  const usedDisplay =
    driveQuota?.usage !== null && driveQuota?.usage !== undefined
      ? formatBytes(driveQuota.usage)
      : formatBytes(initialStats.totalBytes);
  const quotaPct =
    driveQuota?.limit && driveQuota.usage
      ? Math.min(100, Math.round((driveQuota.usage / driveQuota.limit) * 100))
      : null;

  const totalContribution = initialStats.uploaderBreakdown.reduce(
    (sum, u) => sum + u.count,
    0
  );

  // Auto-advance featured spotlight carousel
  useEffect(() => {
    if (spotlightPaused || featuredMedia.length <= 1 || lightboxIndex !== null) return;
    const t = setInterval(() => {
      setSpotlightIdx((prev) => (prev + 1) % featuredMedia.length);
    }, 6000);
    return () => clearInterval(t);
  }, [spotlightPaused, featuredMedia.length, lightboxIndex]);

  const activeSpotlight =
    featuredMedia[spotlightIdx % Math.max(1, featuredMedia.length)] ?? null;

  const openLightbox = (list: MediaItem[], idx: number) => {
    setLightboxList(list);
    setLightboxIndex(idx);
  };

  const handleUpdated = (updated: MediaItem) => {
    setRecentMedia((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    setFeaturedMedia((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    setLightboxList((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
  };

  const handleDeleted = (id: string) => {
    setRecentMedia((prev) => prev.filter((m) => m.id !== id));
    setFeaturedMedia((prev) => prev.filter((m) => m.id !== id));
    setLightboxList((prev) => {
      const next = prev.filter((m) => m.id !== id);
      if (next.length === 0) setLightboxIndex(null);
      else if (lightboxIndex !== null && lightboxIndex >= next.length) {
        setLightboxIndex(next.length - 1);
      }
      return next;
    });
  };

  return (
    <div className="space-y-7 sm:space-y-9">
      {/* Editorial Greeting + Milestone Pill */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"
      >
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[11px] uppercase tracking-[0.24em] text-gold">
              Private Sanctuary
            </span>
            {initialStats.primaryMilestone && (
              <Link
                href="/timeline"
                className="inline-flex items-center gap-1.5 rounded-full border border-gold/28 bg-burgundy-deep/55 px-3 py-0.5 text-[11px] text-gold-soft transition hover:border-gold/50"
              >
                <Sparkles className="h-3 w-3 text-gold" />
                <span className="tabular-nums">
                  {daysSince(initialStats.primaryMilestone.date)} days since{" "}
                  {initialStats.primaryMilestone.title}
                </span>
              </Link>
            )}
          </div>
          <h1 className="mt-2 font-display text-4xl font-light tracking-wide text-cream sm:text-5xl">
            Welcome back, {userName}
          </h1>
          <p className="mt-1.5 text-sm text-cream-muted">
            Every photograph and film preserved privately in our shared vault.
          </p>
        </div>

        <Link
          href="/upload"
          className="btn-primary hidden items-center gap-2.5 rounded-full px-6 py-3 text-sm font-medium tracking-wide sm:inline-flex"
        >
          <Upload className="h-4 w-4 text-gold-soft" />
          Quick Upload
        </Link>
      </motion.section>

      {/* Mobile Swipeable Quick Actions */}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:hidden">
        {[
          { href: "/upload", label: "Upload", icon: Upload, gold: true },
          { href: "/gallery", label: "Photos", icon: Images },
          { href: "/videos", label: "Videos", icon: Film },
          { href: "/albums", label: "Albums", icon: FolderHeart },
          { href: "/timeline", label: "Timeline", icon: CalendarHeart },
          {
            href: "/trash",
            label:
              initialStats.trashCount > 0
                ? `Trash (${initialStats.trashCount})`
                : "Trash",
            icon: Trash2,
          },
          { href: "/settings", label: "Settings", icon: Settings },
        ].map((chip) => {
          const Icon = chip.icon;
          return (
            <Link
              key={chip.href}
              href={chip.href}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition active:scale-95 ${
                chip.gold
                  ? "border-gold/45 bg-burgundy/80 text-cream"
                  : "border-cream/10 bg-velvet/80 text-cream-muted"
              }`}
            >
              <Icon className="h-3.5 w-3.5 text-gold-soft" />
              <span>{chip.label}</span>
            </Link>
          );
        })}
      </div>

      {/* Drive Connection Warning Banner */}
      {!initialStats.drive.connected && (
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-gold/30 bg-burgundy-deep/55 px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-gold" />
            <div>
              <p className="text-sm font-medium text-cream">
                Shared Google Drive vault is awaiting one-time owner authorization
              </p>
              <p className="mt-0.5 text-xs text-cream-muted">
                {initialStats.drive.error ||
                  (initialStats.drive.canManageStorage
                    ? `Complete the one-time OAuth authorization using ${initialStats.drive.ownerEmail ?? "the dedicated owner Google account"} in Settings. Both accounts will share it automatically afterward.`
                    : "The vault owner will authorize the shared Google Drive once. You do not need to connect your personal Google account.")}
              </p>
            </div>
          </div>
          {initialStats.drive.canManageStorage && (
            <Link
              href="/settings"
              className="btn-secondary shrink-0 rounded-xl px-4 py-2 text-xs font-medium text-gold-soft"
            >
              Authorize Vault
            </Link>
          )}
        </div>
      )}

      {/* Featured Spotlight Hero Carousel */}
      {activeSpotlight ? (
        <section
          onMouseEnter={() => setSpotlightPaused(true)}
          onMouseLeave={() => setSpotlightPaused(false)}
          className="glass-panel-gold relative overflow-hidden rounded-3xl"
        >
          <div className="relative aspect-[16/11] w-full overflow-hidden bg-black sm:aspect-[21/9]">
            <AnimatePresence mode="wait">
              <motion.button
                key={activeSpotlight.id}
                type="button"
                onClick={() => openLightbox(featuredMedia, spotlightIdx % featuredMedia.length)}
                initial={{ opacity: 0, scale: 1.04 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="group relative block h-full w-full text-left"
              >
                <img
                  src={activeSpotlight.thumbnailUrl}
                  alt={activeSpotlight.fileName}
                  className="ken-burns h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#070506] via-[#070506]/35 to-transparent sm:bg-gradient-to-r sm:from-[#070506]/92 sm:via-[#070506]/42 sm:to-transparent" />

                <div className="absolute inset-x-0 bottom-0 p-5 sm:inset-y-0 sm:flex sm:max-w-lg sm:flex-col sm:justify-end sm:p-9">
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-gold/35 bg-obsidian/65 px-3 py-1 text-[10px] font-medium uppercase tracking-[0.2em] text-gold-soft backdrop-blur-md">
                    {activeSpotlight.isFavorite ? (
                      <>
                        <Star className="h-3 w-3 fill-gold text-gold" /> Featured Favorite
                      </>
                    ) : (
                      "Latest Memory"
                    )}
                  </span>
                  <h2 className="mt-3 truncate font-display text-3xl font-light text-cream sm:text-4xl">
                    {activeSpotlight.fileName}
                  </h2>
                  <p className="mt-1.5 text-xs text-cream-muted">
                    {formatDate(activeSpotlight.capturedAt || activeSpotlight.createdAt)} ·
                    Added by {activeSpotlight.uploadedBy.displayName}
                    {activeSpotlight.mediaType === "video" && activeSpotlight.durationSeconds
                      ? ` · ${formatDuration(activeSpotlight.durationSeconds)}`
                      : ""}
                  </p>
                  <span className="mt-4 inline-flex w-fit items-center gap-2 rounded-full border border-cream/15 bg-cream/10 px-4 py-1.5 text-xs font-medium text-cream backdrop-blur-md transition group-hover:border-gold/50 group-hover:bg-gold/15">
                    {activeSpotlight.mediaType === "video" ? (
                      <>
                        <Play className="h-3.5 w-3.5 fill-cream" /> Play Film
                      </>
                    ) : (
                      <>
                        Open Full View <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </span>
                </div>
              </motion.button>
            </AnimatePresence>

            {featuredMedia.length > 1 && (
              <div className="absolute bottom-4 right-5 z-10 flex items-center gap-1.5 sm:bottom-8 sm:right-8">
                {featuredMedia.map((m, i) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-label={`Spotlight ${i + 1}`}
                    onClick={() => setSpotlightIdx(i)}
                    className={`h-1.5 rounded-full transition-all ${
                      i === spotlightIdx % featuredMedia.length
                        ? "w-7 bg-gold"
                        : "w-1.5 bg-cream/35 hover:bg-cream/70"
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      ) : (
        <div className="glass-panel flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
          <Cloud className="h-9 w-9 text-gold/65" />
          <p className="mt-4 font-display text-3xl font-light text-cream">
            Your archive awaits its first memory
          </p>
          <p className="mt-2 max-w-md text-sm text-cream-muted">
            Upload your favorite photos and films to fill your private sanctuary
            with cinematic full-resolution memories.
          </p>
          <Link
            href="/upload"
            className="btn-primary mt-6 inline-flex items-center gap-2 rounded-full px-7 py-3 text-sm font-medium"
          >
            <Upload className="h-4 w-4 text-gold-soft" />
            Upload First Memory
          </Link>
        </div>
      )}

      {/* Metrics Grid */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {[
          {
            label: "Photos",
            value: String(initialStats.totalPhotos),
            sub: "Full resolution",
            icon: Images,
            href: "/gallery",
          },
          {
            label: "Videos",
            value: String(initialStats.totalVideos),
            sub: "Range-streamed HD",
            icon: Film,
            href: "/videos",
          },
          {
            label: "Albums",
            value: String(initialStats.totalAlbums),
            sub: initialStats.trashCount > 0 ? `${initialStats.trashCount} in Trash` : "Shared collections",
            icon: FolderHeart,
            href: "/albums",
          },
          {
            label: "Vault Storage",
            value: usedDisplay,
            sub:
              driveQuota?.limit !== null && driveQuota?.limit !== undefined
                ? `of ${formatBytes(driveQuota.limit)}`
                : "Private Google Drive",
            icon: HardDrive,
            href: "/settings",
          },
        ].map((card, i) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.05 * i }}
              whileTap={{ scale: 0.98 }}
            >
              <Link
                href={card.href}
                className="glass-panel group block rounded-2xl p-4 transition hover:border-gold/38 sm:p-5"
              >
                <div className="flex items-center justify-between">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-stone-warm sm:text-[11px]">
                    {card.label}
                  </p>
                  <Icon className="h-4 w-4 text-gold/75 transition group-hover:scale-110 group-hover:text-gold" />
                </div>
                <p className="mt-3 font-display text-3xl font-light tabular-nums text-cream sm:mt-4 sm:text-4xl">
                  {card.value}
                </p>
                <p className="mt-1 truncate text-[11px] text-cream-muted/75 sm:text-xs">
                  {card.sub}
                </p>
                {card.label === "Vault Storage" && quotaPct !== null && (
                  <div className="mt-3 h-1 overflow-hidden rounded-full bg-cream/10">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${quotaPct}%` }}
                      transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                      className="h-full rounded-full bg-gradient-to-r from-burgundy-glow to-gold"
                    />
                  </div>
                )}
              </Link>
            </motion.div>
          );
        })}
      </section>

      {/* Shared Contribution Bar */}
      {totalContribution > 0 && initialStats.uploaderBreakdown.length > 0 && (
        <section className="glass-panel rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[11px] uppercase tracking-[0.2em] text-gold">
              Shared Contributions
            </span>
            <div className="flex flex-wrap items-center gap-4 text-cream-muted">
              {initialStats.uploaderBreakdown.map((u, idx) => (
                <span key={u.userId} className="inline-flex items-center gap-1.5 tabular-nums">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      idx === 0 ? "bg-gold" : "bg-rose-muted"
                    }`}
                  />
                  <span>{u.displayName}:</span>
                  <strong className="text-cream">{u.count}</strong>
                </span>
              ))}
            </div>
          </div>
          <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-cream/8">
            {initialStats.uploaderBreakdown.map((u, idx) => {
              const pct = (u.count / totalContribution) * 100;
              return (
                <motion.div
                  key={u.userId}
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                  className={
                    idx === 0
                      ? "h-full bg-gradient-to-r from-gold to-gold-soft"
                      : "h-full bg-gradient-to-r from-burgundy-glow to-rose-muted"
                  }
                />
              );
            })}
          </div>
        </section>
      )}

      {/* On This Day Time Capsule (only shown when prior-year memories exist) */}
      {initialStats.onThisDay.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-gold" />
            <h2 className="font-display text-2xl font-light text-cream sm:text-3xl">
              On This Day
            </h2>
          </div>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            {initialStats.onThisDay.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openLightbox(initialStats.onThisDay, idx)}
                className="group relative aspect-[3/4] w-40 shrink-0 overflow-hidden rounded-2xl border border-gold/25 bg-velvet sm:w-48"
              >
                <img
                  src={item.thumbnailUrl}
                  alt={item.fileName}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-3 text-left">
                  <p className="text-[11px] font-medium text-gold-soft">
                    {new Date(item.capturedAt || item.createdAt).getFullYear()}
                  </p>
                  <p className="truncate text-xs text-cream">{item.fileName}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Bottom Split: Recently Uploaded + Recent Activity */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-light tracking-wide text-cream sm:text-3xl">
              Recently Added
            </h2>
            <Link
              href="/gallery"
              className="inline-flex items-center gap-1 text-xs uppercase tracking-[0.16em] text-gold transition hover:text-gold-soft"
            >
              See All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentMedia.length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center text-sm text-stone-warm">
              No memories uploaded yet.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-3">
              {recentMedia.slice(0, 8).map((item, idx) => (
                <motion.button
                  key={item.id}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => openLightbox(recentMedia, idx)}
                  className="group relative aspect-square overflow-hidden rounded-2xl border border-cream/8 bg-velvet text-left transition hover:border-gold/40"
                >
                  <img
                    src={item.thumbnailUrl}
                    alt={item.fileName}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-70 transition group-hover:opacity-100" />
                  {item.mediaType === "video" && (
                    <span className="absolute right-2 top-2 rounded-full bg-black/65 p-1.5 backdrop-blur">
                      <Play className="h-2.5 w-2.5 fill-cream text-cream" />
                    </span>
                  )}
                  <div className="absolute inset-x-0 bottom-0 hidden p-2.5 sm:block">
                    <p className="truncate text-[11px] font-medium text-cream">
                      {item.fileName}
                    </p>
                    <p className="text-[10px] text-cream-muted/75">
                      {formatRelativeTime(item.createdAt)}
                    </p>
                  </div>
                </motion.button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-light tracking-wide text-cream sm:text-3xl">
              Activity
            </h2>
            {initialStats.trashCount > 0 && (
              <Link
                href="/trash"
                className="inline-flex items-center gap-1 rounded-full border border-cream/10 bg-velvet/70 px-2.5 py-1 text-[10px] uppercase tracking-wider text-rose-soft transition hover:border-rose-muted/40"
              >
                <Trash2 className="h-3 w-3" /> {initialStats.trashCount} in Trash
              </Link>
            )}
          </div>
          <div className="glass-panel rounded-2xl p-4">
            {initialStats.recentActivity.length === 0 ? (
              <p className="py-8 text-center text-xs text-stone-warm">
                Activity will appear here as you upload, curate, and favorite memories.
              </p>
            ) : (
              <ul className="divide-y divide-cream/6">
                {initialStats.recentActivity.map((act) => (
                  <li
                    key={act.id}
                    className="flex items-start gap-3 py-3 first:pt-1 last:pb-1"
                  >
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold/75" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs leading-relaxed text-cream-muted">
                        {act.summary}
                      </p>
                      <p className="mt-0.5 text-[10px] text-stone-warm">
                        {formatRelativeTime(act.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <MediaLightbox
        items={lightboxList}
        activeIndex={lightboxIndex}
        albums={albums}
        onClose={() => setLightboxIndex(null)}
        onIndexChange={setLightboxIndex}
        onItemUpdated={handleUpdated}
        onItemDeleted={handleDeleted}
      />
    </div>
  );
}
