"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Cloud,
  Film,
  FolderHeart,
  HardDrive,
  Images,
  Play,
  Star,
  Upload,
} from "lucide-react";
import type {
  ActivityItem,
  AlbumSummary,
  DriveStatusPayload,
  MediaItem,
} from "@/types/api";
import { formatBytes, formatDuration, formatRelativeTime } from "@/lib/format";
import { MediaLightbox } from "./MediaLightbox";

interface DashboardClientProps {
  userName: string;
  initialStats: {
    totalPhotos: number;
    totalVideos: number;
    totalBytes: number;
    totalAlbums: number;
    recentMedia: MediaItem[];
    featuredMedia: MediaItem[];
    recentActivity: ActivityItem[];
    drive: DriveStatusPayload;
  };
  albums: AlbumSummary[];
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

  const driveQuota = initialStats.drive.quota;
  const usedDisplay =
    driveQuota?.usage !== null && driveQuota?.usage !== undefined
      ? formatBytes(driveQuota.usage)
      : formatBytes(initialStats.totalBytes);
  const quotaPct =
    driveQuota?.limit && driveQuota.usage
      ? Math.min(100, Math.round((driveQuota.usage / driveQuota.limit) * 100))
      : null;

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
    <div className="space-y-9">
      {/* Header */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"
      >
        <div>
          <p className="text-[11px] uppercase tracking-[0.24em] text-gold">
            Private Sanctuary
          </p>
          <h1 className="mt-2 font-display text-4xl font-light tracking-wide text-cream sm:text-5xl">
            Welcome back, {userName}
          </h1>
          <p className="mt-2 text-sm text-cream-muted">
            Every photograph and film preserved safely inside our private Drive vault.
          </p>
        </div>

        <Link
          href="/upload"
          className="btn-primary inline-flex w-fit items-center gap-2.5 rounded-full px-6 py-3 text-sm font-medium tracking-wide"
        >
          <Upload className="h-4 w-4 text-gold-soft" />
          Quick Upload
        </Link>
      </motion.section>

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

      {/* Metrics Row */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: "Total Photos",
            value: String(initialStats.totalPhotos),
            sub: "Full resolution",
            icon: Images,
            href: "/gallery",
          },
          {
            label: "Total Videos",
            value: String(initialStats.totalVideos),
            sub: "Streamable HD",
            icon: Film,
            href: "/videos",
          },
          {
            label: "Albums",
            value: String(initialStats.totalAlbums),
            sub: "Curated collections",
            icon: FolderHeart,
            href: "/albums",
          },
          {
            label: "Storage Used",
            value: usedDisplay,
            sub:
              driveQuota?.limit !== null && driveQuota?.limit !== undefined
                ? `of ${formatBytes(driveQuota.limit)} Drive`
                : initialStats.drive.connected
                ? "Google Drive Vault"
                : "Library metadata",
            icon: HardDrive,
            href: "/settings",
          },
        ].map((card, i) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.06 * i }}
            >
              <Link
                href={card.href}
                className="glass-panel group block rounded-2xl p-5 transition hover:border-gold/35"
              >
                <div className="flex items-center justify-between">
                  <p className="text-[11px] uppercase tracking-[0.18em] text-stone-warm">
                    {card.label}
                  </p>
                  <Icon className="h-4 w-4 text-gold/75 transition group-hover:text-gold" />
                </div>
                <p className="mt-4 font-display text-3xl font-light text-cream sm:text-4xl">
                  {card.value}
                </p>
                <p className="mt-1 text-xs text-cream-muted/75">{card.sub}</p>
                {card.label === "Storage Used" && quotaPct !== null && (
                  <div className="mt-3 h-1 overflow-hidden rounded-full bg-cream/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-burgundy-glow to-gold"
                      style={{ width: `${quotaPct}%` }}
                    />
                  </div>
                )}
              </Link>
            </motion.div>
          );
        })}
      </section>

      {/* Featured Memories */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-light tracking-wide text-cream sm:text-3xl">
              Featured Memories
            </h2>
            <p className="text-xs text-stone-warm">
              Favorited highlights and newest moments
            </p>
          </div>
          <Link
            href="/gallery"
            className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.16em] text-gold transition hover:text-gold-soft"
          >
            View Gallery <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {featuredMedia.length === 0 ? (
          <div className="glass-panel flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
            <Cloud className="h-8 w-8 text-gold/60" />
            <p className="mt-4 font-display text-2xl text-cream">
              Your archive awaits its first memory
            </p>
            <p className="mt-2 max-w-md text-sm text-cream-muted">
              Once Google Drive is connected, upload your favorite photos and
              videos to fill your private sanctuary.
            </p>
            <Link
              href="/upload"
              className="btn-primary mt-6 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-sm font-medium"
            >
              <Upload className="h-4 w-4" />
              Upload First Memory
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {featuredMedia.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openLightbox(featuredMedia, idx)}
                className="group relative aspect-[3/4] overflow-hidden rounded-2xl border border-cream/8 bg-velvet text-left transition hover:border-gold/40"
              >
                <img
                  src={item.thumbnailUrl}
                  alt={item.fileName}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                {item.isFavorite && (
                  <Star className="absolute right-2.5 top-2.5 h-3.5 w-3.5 fill-gold text-gold" />
                )}
                {item.mediaType === "video" && (
                  <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] text-cream backdrop-blur">
                    <Play className="h-2.5 w-2.5 fill-cream" />
                    {formatDuration(item.durationSeconds)}
                  </span>
                )}
                <div className="absolute inset-x-0 bottom-0 p-3">
                  <p className="truncate text-xs font-medium text-cream">
                    {item.fileName}
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-cream-muted/80">
                    {item.uploadedBy.displayName}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Bottom Split: Recently Uploaded + Recent Activity */}
      <section className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-light tracking-wide text-cream">
              Recently Uploaded
            </h2>
            <Link
              href="/timeline"
              className="text-xs uppercase tracking-[0.16em] text-stone-warm transition hover:text-cream"
            >
              Timeline
            </Link>
          </div>

          {recentMedia.length === 0 ? (
            <div className="glass-panel rounded-2xl p-8 text-center text-sm text-stone-warm">
              No uploads yet.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {recentMedia.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openLightbox(recentMedia, idx)}
                  className="group relative aspect-square overflow-hidden rounded-xl border border-cream/8 bg-velvet text-left transition hover:border-gold/35"
                >
                  <img
                    src={item.thumbnailUrl}
                    alt={item.fileName}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-80 transition group-hover:opacity-100" />
                  {item.mediaType === "video" && (
                    <span className="absolute right-2 top-2 rounded-full bg-black/65 p-1.5 backdrop-blur">
                      <Play className="h-3 w-3 fill-cream text-cream" />
                    </span>
                  )}
                  <div className="absolute inset-x-0 bottom-0 p-2.5">
                    <p className="truncate text-[11px] font-medium text-cream">
                      {item.fileName}
                    </p>
                    <p className="text-[10px] text-cream-muted/75">
                      {formatRelativeTime(item.createdAt)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <h2 className="font-display text-2xl font-light tracking-wide text-cream">
            Recent Activity
          </h2>
          <div className="glass-panel rounded-2xl p-4">
            {initialStats.recentActivity.length === 0 ? (
              <p className="py-8 text-center text-xs text-stone-warm">
                Activity will appear here as you upload, curate, and favorite memories.
              </p>
            ) : (
              <ul className="divide-y divide-cream/6">
                {initialStats.recentActivity.map((act) => (
                  <li key={act.id} className="flex items-start gap-3 py-3 first:pt-1 last:pb-1">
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
