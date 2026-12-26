"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import {
  BookOpen,
  Clapperboard,
  FolderHeart,
  Heart,
  House,
  Image as ImageIcon,
  Plus,
  Search,
  Settings,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import type { ClientUser } from "@/types/api";
import { cn } from "@/lib/format";
import type { UploadLimits } from "@/lib/upload-file";
import { BrandMark } from "./BrandMark";
import { CommandPalette } from "./CommandPalette";
import { ShortcutsDialog } from "./ShortcutsDialog";
import { TimeZoneProvider } from "./TimeZone";
import { ToastProvider } from "./ToastProvider";
import { UploadProvider } from "./UploadProvider";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

const LIBRARY: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: House },
  { href: "/gallery", label: "Photos", icon: ImageIcon },
  { href: "/videos", label: "Videos", icon: Clapperboard },
  { href: "/favorites", label: "Favorites", icon: Heart },
  { href: "/albums", label: "Albums", icon: FolderHeart },
  { href: "/timeline", label: "Our Story", icon: BookOpen },
];
const UTILITY: NavItem[] = [
  { href: "/trash", label: "Trash", icon: Trash2 },
  { href: "/settings", label: "Settings", icon: Settings },
];
/** Videos and favorites sit one tap away, in the switcher at the top of Photos. */
const TABS = {
  before: [LIBRARY[0]!, LIBRARY[1]!],
  after: [LIBRARY[4]!, { ...LIBRARY[5]!, label: "Story" }],
};
const PHOTO_PATHS = ["/gallery", "/videos", "/favorites"];

export function AppShell({
  user,
  timeZone,
  uploadLimits,
  children,
}: {
  user: ClientUser;
  timeZone: string;
  uploadLimits: UploadLimits;
  children: React.ReactNode;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <TimeZoneProvider timeZone={timeZone}>
        <ToastProvider>
          <UploadProvider limits={uploadLimits}>
            <Shell user={user}>{children}</Shell>
          </UploadProvider>
        </ToastProvider>
      </TimeZoneProvider>
    </MotionConfig>
  );
}

function Shell({ user, children }: { user: ClientUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (document.querySelector("dialog[open]")) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      setSearchOpen(true);
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.target as Element).closest("input, textarea, select, [contenteditable]")) return;
    if (e.key === "/") {
      e.preventDefault();
      setSearchOpen(true);
    } else if (e.key === "?") setHelpOpen(true);
    else if (e.key === "u") router.push("/upload");
  });
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const sideLink = ({ href, label, icon: Icon }: NavItem) => {
    const current = isCurrent(href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={current ? "page" : undefined}
        className={cn(
          "relative flex h-10 items-center gap-3.5 rounded-md pl-4 pr-3 transition-colors",
          current ? "text-ink" : "text-ink-2 hover:text-ink"
        )}
      >
        {current && (
          <motion.span
            layoutId="nav-current"
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-y-2.5 left-0 w-[2px] rounded-full bg-champagne"
          />
        )}
        <Icon className={cn("size-[1.1rem]", !current && "opacity-80")} strokeWidth={1.6} />
        {label}
      </Link>
    );
  };

  const tab = ({ href, label, icon: Icon }: NavItem) => {
    const current = href === "/gallery" ? PHOTO_PATHS.some(isCurrent) : isCurrent(href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={current ? "page" : undefined}
        className={cn(
          "relative flex flex-1 flex-col items-center gap-1 pb-1.5 pt-2.5 text-[0.6875rem]",
          current ? "text-ink" : "text-ink-3"
        )}
      >
        {current && (
          <motion.span
            layoutId="tab-current"
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="absolute top-0 h-[2px] w-7 rounded-full bg-champagne"
          />
        )}
        <Icon className="size-[1.35rem]" strokeWidth={1.6} />
        {label}
      </Link>
    );
  };

  return (
    <>
      <a
        href="#content"
        className="btn btn-primary fixed left-4 top-4 z-[70] -translate-y-24 focus:translate-y-0"
      >
        Skip to content
      </a>

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto px-4 pb-5 pt-7 lg:flex">
        <Link href="/dashboard" className="flex items-center gap-3 px-3 font-serif text-xl tracking-tight">
          <BrandMark />
          Our Memories
        </Link>
        <Link href="/upload" className="btn btn-primary mx-1 mt-8">
          <Plus className="size-4" />
          Add memories
        </Link>
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="mx-1 mt-2 flex h-10 items-center gap-3 rounded-lg px-3 text-ink-2 hover:bg-ink/6 hover:text-ink"
        >
          <Search className="size-[1.1rem]" strokeWidth={1.6} />
          Search
          <kbd className="ml-auto font-sans text-xs text-ink-3">⌘K</kbd>
        </button>
        <nav aria-label="Main" className="mt-6 flex flex-1 flex-col">
          {LIBRARY.map(sideLink)}
          <div className="mt-auto pt-8">{UTILITY.map(sideLink)}</div>
        </nav>
        <p className="truncate px-4 pt-4 text-sm text-ink-3">Signed in as {user.displayName}</p>
      </aside>

      <header className="sticky top-0 z-30 flex items-center bg-canvas/92 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-md lg:hidden">
        <Link href="/dashboard" className="mr-auto flex h-14 items-center gap-2.5 font-serif text-lg tracking-tight">
          <BrandMark size={24} />
          Our Memories
        </Link>
        <button type="button" className="icon-btn" aria-label="Search" onClick={() => setSearchOpen(true)}>
          <Search className="size-5" strokeWidth={1.7} />
        </button>
        <Link
          href="/settings"
          aria-label="Settings"
          className="ml-1 grid size-9 place-items-center rounded-full bg-wine font-serif text-base text-on-wine"
        >
          {user.displayName.charAt(0).toUpperCase()}
        </Link>
      </header>

      <main id="content" tabIndex={-1} className="pb-28 outline-none lg:pb-16 lg:pl-60">
        {children}
      </main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 flex bg-canvas/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_var(--line)] backdrop-blur-md lg:hidden"
      >
        {TABS.before.map(tab)}
        <Link href="/upload" aria-label="Add memories" className="grid flex-1 place-items-center">
          <span className="grid h-9 w-12 place-items-center rounded-lg bg-ink text-canvas">
            <Plus className="size-5" />
          </span>
        </Link>
        {TABS.after.map(tab)}
      </nav>

      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onShowShortcuts={() => setHelpOpen(true)}
      />
      <ShortcutsDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
    </>
  );
}
