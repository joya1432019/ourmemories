"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import {
  CalendarHeart,
  Film,
  FolderHeart,
  Images,
  LayoutDashboard,
  Lock,
  LogOut,
  Search,
  Settings,
  Trash2,
  Upload,
} from "lucide-react";
import type { ClientUser } from "@/types/api";
import { cn } from "@/lib/format";
import { BrandMark } from "./BrandMark";
import { CommandPalette } from "./CommandPalette";
import { ToastProvider } from "./ToastProvider";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Sanctuary", icon: LayoutDashboard },
  { href: "/gallery", label: "Photos", icon: Images },
  { href: "/videos", label: "Videos", icon: Film },
  { href: "/albums", label: "Albums", icon: FolderHeart },
  { href: "/timeline", label: "Timeline", icon: CalendarHeart },
  { href: "/upload", label: "Upload", icon: Upload },
  { href: "/trash", label: "Trash", icon: Trash2 },
  { href: "/settings", label: "Settings", icon: Settings },
];

const MOBILE_DOCK_ITEMS = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/gallery", label: "Photos", icon: Images },
  { href: "/videos", label: "Videos", icon: Film },
  { href: "/albums", label: "Albums", icon: FolderHeart },
  { href: "/timeline", label: "Timeline", icon: CalendarHeart },
];

export function AppShell({
  user,
  children,
}: {
  user: ClientUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <div className="ambient-canvas flex min-h-dvh overflow-x-clip">
          {/* Drifting GPU-composited ambient light layers */}
          <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
            <div
              className="ambient-orb-burgundy absolute -right-24 -top-24 h-[460px] w-[460px] rounded-full opacity-30 blur-[110px]"
              style={{
                background:
                  "radial-gradient(circle, rgba(120,34,55,0.85) 0%, transparent 70%)",
              }}
            />
            <div
              className="ambient-orb-gold absolute -bottom-32 -left-24 h-[420px] w-[420px] rounded-full opacity-20 blur-[120px]"
              style={{
                background:
                  "radial-gradient(circle, rgba(201,169,110,0.65) 0%, transparent 70%)",
              }}
            />
          </div>
          <div className="film-grain" aria-hidden="true" />

          {/* Desktop Sidebar */}
          <aside className="sticky top-0 z-20 hidden h-dvh w-64 shrink-0 flex-col justify-between border-r border-cream/8 bg-obsidian/72 px-4 py-6 backdrop-blur-2xl lg:flex">
            <div>
              <Link
                href="/dashboard"
                className="group flex items-center gap-3 px-2.5"
              >
                <BrandMark size={30} />
                <div>
                  <p className="font-display text-2xl font-medium tracking-wide text-cream transition group-hover:text-gold-soft">
                    Our Memories
                  </p>
                  <p className="flex items-center gap-1 text-[10px] uppercase tracking-[0.22em] text-stone-warm">
                    <Lock className="h-2.5 w-2.5 text-gold/80" />
                    Private Archive
                  </p>
                </div>
              </Link>

              {/* Quick Command Search Trigger */}
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="mt-7 flex w-full items-center justify-between rounded-xl border border-cream/8 bg-cream/[0.03] px-3 py-2.5 text-xs text-stone-warm transition hover:border-gold/30 hover:bg-cream/[0.06] hover:text-cream-muted"
              >
                <span className="flex items-center gap-2.5">
                  <Search className="h-3.5 w-3.5 text-gold/75" />
                  <span>Search vault...</span>
                </span>
                <kbd className="rounded border border-cream/10 bg-obsidian/80 px-1.5 py-0.5 font-sans text-[10px] text-stone-warm">
                  ⌘K
                </kbd>
              </button>

              <nav className="mt-6 space-y-1" aria-label="Primary navigation">
                {NAV_ITEMS.map((item) => {
                  const active =
                    pathname === item.href ||
                    (item.href !== "/dashboard" &&
                      pathname.startsWith(item.href + "/"));
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "relative flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-sm transition-colors",
                        active
                          ? "text-cream"
                          : "text-cream-muted/75 hover:text-cream"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="sidebar-active-pill"
                          transition={{
                            type: "spring",
                            stiffness: 420,
                            damping: 34,
                          }}
                          className="absolute inset-0 rounded-xl border border-gold/28 bg-burgundy-deep/70 shadow-[inset_0_1px_0_rgba(246,239,232,0.08)]"
                        />
                      )}
                      <Icon
                        className={cn(
                          "relative z-10 h-4 w-4 transition",
                          active ? "text-gold" : "text-stone-warm"
                        )}
                      />
                      <span className="relative z-10 font-medium tracking-wide">
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-3 border-t border-cream/8 pt-5">
              <div className="flex items-center gap-3 px-2">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gold/35 bg-gradient-to-br from-burgundy to-obsidian font-display text-base text-gold-soft shadow-inner">
                  {user.displayName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-cream">
                    {user.displayName}
                  </p>
                  <p className="truncate text-xs text-stone-warm">
                    @{user.username}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-sm text-cream-muted transition hover:bg-cream/5 hover:text-rose-soft disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                <span>{loggingOut ? "Signing out..." : "Sign out"}</span>
              </button>
            </div>
          </aside>

          {/* Main Content Area */}
          <div className="relative z-10 flex min-w-0 flex-1 flex-col">
            {/* Mobile Sticky Glass Header */}
            <header className="sticky top-0 z-30 flex items-center justify-between border-b border-cream/8 bg-obsidian/78 px-4 py-3 backdrop-blur-2xl lg:hidden">
              <Link href="/dashboard" className="flex items-center gap-2.5">
                <BrandMark size={24} />
                <span className="font-display text-xl font-medium tracking-wide text-cream">
                  Our Memories
                </span>
              </Link>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search memories"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-cream/10 bg-cream/[0.04] text-cream-muted transition active:scale-95"
                >
                  <Search className="h-4 w-4" />
                </button>
                <Link
                  href="/upload"
                  className="btn-primary inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium"
                >
                  <Upload className="h-3.5 w-3.5 text-gold-soft" />
                  <span>Upload</span>
                </Link>
                <Link
                  href="/settings"
                  aria-label="Settings"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/35 bg-gradient-to-br from-burgundy to-obsidian font-display text-sm text-gold-soft transition active:scale-95"
                >
                  {user.displayName.charAt(0).toUpperCase()}
                </Link>
              </div>
            </header>

            <motion.main
              key={pathname}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-28 pt-5 sm:px-8 sm:pt-9 lg:px-10 lg:pb-14"
            >
              {children}
            </motion.main>
          </div>

          {/* Mobile Floating Glass Bottom Dock with Spring Active Pill */}
          <nav
            className="glass-panel-gold pb-safe fixed inset-x-3 bottom-2.5 z-40 flex items-center justify-around rounded-2xl px-1.5 pt-1.5 shadow-[0_24px_60px_-10px_rgba(0,0,0,0.95)] lg:hidden"
            aria-label="Mobile navigation"
          >
            {MOBILE_DOCK_ITEMS.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/dashboard" &&
                  pathname.startsWith(item.href + "/"));
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative flex min-w-[56px] flex-col items-center gap-0.5 rounded-xl px-2.5 py-2 text-[10px] tracking-wide transition active:scale-95",
                    active ? "text-gold-soft" : "text-stone-warm"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="mobile-dock-active"
                      transition={{
                        type: "spring",
                        stiffness: 480,
                        damping: 36,
                      }}
                      className="absolute inset-0 rounded-xl border border-gold/25 bg-burgundy-deep/75"
                    />
                  )}
                  <Icon className="relative z-10 h-[18px] w-[18px]" />
                  <span className="relative z-10 font-medium">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <CommandPalette
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
          />
        </div>
      </ToastProvider>
    </MotionConfig>
  );
}
