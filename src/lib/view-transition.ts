"use client";

import { flushSync } from "react-dom";

const nameOf = (el: Element | null | undefined, name: string) => {
  if (el instanceof HTMLElement) el.style.viewTransitionName = name;
};

/**
 * Runs a state update inside a browser view transition. `from` and `to` share a name, so the
 * browser morphs one into the other. Without support, or with reduced motion, it just updates.
 */
export function morph(
  update: () => void,
  from?: Element | null,
  to?: () => Element | null
) {
  if (
    !document.startViewTransition ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    update();
    to?.();
    return;
  }
  let target: Element | null | undefined;
  nameOf(from, "memory");
  const transition = document.startViewTransition(() => {
    nameOf(from, "");
    flushSync(update);
    target = to?.();
    nameOf(target, "memory");
  });
  transition.ready.catch(() => undefined);
  void transition.finished.finally(() => nameOf(target, ""));
}

/** The on-screen tile for a memory, if there is one. */
export function findTile(id: string | null): Element | null {
  return (
    [...document.querySelectorAll(`[data-media-id="${id}"]`)].find((el) => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.bottom > 0 && box.top < window.innerHeight;
    }) ?? null
  );
}

/** Brings the page back to the memory that was open, for eyes and for keyboard focus. */
export function returnToTile(id: string | null): Element | null {
  if (!findTile(id)) {
    document.querySelector(`[data-media-id="${id}"]`)?.scrollIntoView({ block: "center" });
  }
  const tile = findTile(id);
  tile?.querySelector("button")?.focus({ preventScroll: true });
  return tile;
}

/** Slides every visible tile to its place in the new gallery layout. */
export function morphLayout(update: () => void) {
  const nameTiles = (on: boolean) => {
    for (const el of document.querySelectorAll("[data-media-id]")) {
      const box = el.getBoundingClientRect();
      const visible = box.bottom > 0 && box.top < window.innerHeight;
      nameOf(el, on && visible ? `tile-${el.getAttribute("data-media-id")}` : "");
    }
  };
  if (
    !document.startViewTransition ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    update();
    return;
  }
  nameTiles(true);
  const transition = document.startViewTransition(() => {
    flushSync(update);
    nameTiles(true);
  });
  transition.ready.catch(() => undefined);
  void transition.finished.finally(() => nameTiles(false));
}
