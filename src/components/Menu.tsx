"use client";

import { useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/format";

export interface MenuItem {
  label: string;
  icon: LucideIcon;
  danger?: boolean;
  onSelect: () => void;
}

const WIDTH = 208;

/** Contextual menu in a native popover: top layer, Esc and outside-click dismissal built in. */
export function Menu({
  label,
  icon: Icon,
  items,
  className,
}: {
  label: string;
  icon: LucideIcon;
  items: MenuItem[];
  className?: string;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number } | null>(
    null
  );

  const open = () => {
    const box = trigger.current!.getBoundingClientRect();
    const opensUp = box.bottom + items.length * 44 + 24 > window.innerHeight;
    setPosition({
      left: Math.max(8, Math.min(box.right - WIDTH, window.innerWidth - WIDTH - 8)),
      ...(opensUp
        ? { bottom: window.innerHeight - box.top + 6 }
        : { top: box.bottom + 6 }),
    });
  };

  const moveFocus = (e: React.KeyboardEvent<HTMLElement>) => {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const options = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]")];
    const next = options.indexOf(document.activeElement as HTMLElement) + step;
    options.at(next % options.length)?.focus();
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={position !== null}
        className={cn("icon-btn", className)}
        onClick={(e) => {
          e.stopPropagation();
          open();
        }}
      >
        <Icon className="size-5" />
      </button>
      {position && (
        <div
          popover="auto"
          role="menu"
          aria-label={label}
          ref={(el) => {
            if (!el || el.matches(":popover-open")) return;
            el.showPopover();
            el.querySelector<HTMLElement>("[role=menuitem]")?.focus();
          }}
          onToggle={(e) => e.newState === "closed" && setPosition(null)}
          onKeyDown={(e) => {
            e.stopPropagation();
            moveFocus(e);
          }}
          onClick={(e) => e.stopPropagation()}
          style={{ ...position, right: "auto", ...(position.top === undefined && { top: "auto" }), width: WIDTH }}
          className="page-in fixed m-0 rounded-xl bg-raised p-1.5 text-ink shadow-2xl"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={cn(
                "flex h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm hover:bg-ink/8 focus-visible:bg-ink/8 focus-visible:outline-none sm:h-10",
                item.danger && "text-wine-ink"
              )}
              onClick={(e) => {
                e.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
                item.onSelect();
              }}
            >
              <item.icon className="size-4 opacity-75" />
              {item.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
