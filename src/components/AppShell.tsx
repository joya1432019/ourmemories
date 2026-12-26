"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  CalendarHeart,
  Film,
  FolderHeart,
  Images,
  LayoutDashboard,
  Lock,
  LogOut,
  Settings,
  Upload,
} from "lucide-react";
import type { ClientUser } from "@/types/api";
import { cn } from "@/lib/format";
import { BrandMark } from "./BrandMark";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Sanctuary", icon: LayoutDashboard },
  { href: "/gallery", label: "Photos", icon: Images },
  { href: "/videos", label: "Videos", icon: Film },
  { href: "/albums", label: "Albums", icon: FolderHeart },
  { href: "/timeline", label: "Timeline", icon: CalendarHeart },
  { href: "/upload", label: "Upload", icon: Upload },
  { href: "/settings", label: "Settings", icon: Settings },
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
    <div className="ambient-canvas flex min-h-screen">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col justify-between border-r border-cream/8 bg-obsidian/80 px-5 py-7 backdrop-blur-xl lg:flex">
        <div>
          <Link href="/dashboard" className="group flex items-center gap-3 px-2">
            <BrandMark size={30} />
            <div>
              <p className="font-display text-2xl font-medium tracking-wide text-cream transition group-hover:text-gold-soft">
                Our Memories
              </p>
              <p className="flex items-center gap-1 text-[10px] uppercase tracking-[0.22em] text-stone-warm">
                <Lock className="h-2.5 w-2.5 text-gold/75" />
                Private Archive
              </p>
            </div>
          </Link>

          <nav className="mt-10 space-y-1.5" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3.5 rounded-xl px-3.5 py-2.5 text-sm transition",
                    active
                      ? "border border-gold/25 bg-burgundy-deep/65 text-cream shadow-[inset_0_1px_0_rgba(246,239,232,0.06)]"
                      : "border border-transparent text-cream-muted/80 hover:bg-cream/5 hover:text-cream"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 transition",
                      active ? "text-gold" : "text-stone-warm"
                    )}
                  />
                  <span className="font-medium tracking-wide">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t border-cream/8 pt-5">
          <div className="flex items-center gap-3 px-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/30 bg-burgundy-deep/70 font-display text-base text-gold-soft">
              {user.displayName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-cream">
                {user.displayName}
              </p>
              <p className="truncate text-xs text-stone-warm">@{user.username}</p>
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

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-cream/8 bg-obsidian/85 px-4 py-3 backdrop-blur-xl lg:hidden">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <BrandMark size={24} />
            <span className="font-display text-xl font-medium tracking-wide text-cream">
              Our Memories
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/upload"
              className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload
            </Link>
            <Link
              href="/settings"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-gold/30 bg-burgundy-deep/60 font-display text-sm text-gold-soft"
              aria-label="Settings"
            >
              {user.displayName.charAt(0).toUpperCase()}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 pb-28 pt-6 sm:px-8 sm:pt-9 lg:px-10 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="glass-panel fixed inset-x-3 bottom-3 z-40 flex items-center justify-around rounded-2xl px-2 py-2 shadow-2xl lg:hidden"
        aria-label="Mobile navigation"
      >
        {[
          { href: "/dashboard", label: "Home", icon: LayoutDashboard },
          { href: "/gallery", label: "Photos", icon: Images },
          { href: "/videos", label: "Videos", icon: Film },
          { href: "/albums", label: "Albums", icon: FolderHeart },
          { href: "/timeline", label: "Timeline", icon: CalendarHeart },
        ].map((item) => {
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[10px] tracking-wide transition",
                active ? "text-gold" : "text-stone-warm hover:text-cream"
              )}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
