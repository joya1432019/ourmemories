"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { animate, useMotionValue, useReducedMotion } from "motion/react";

const MAX_ZOOM = 6;
const EASE = [0.22, 1, 0.36, 1] as const;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

type Point = { x: number; y: number };

/**
 * Touch, mouse and trackpad handling for the viewer: swipe between memories, pull down to close,
 * pinch or double-tap to zoom towards the finger, and pan while zoomed.
 */
export function useStageGestures(
  stage: React.RefObject<HTMLDivElement | null>,
  options: {
    zoomable: boolean;
    hasPrev: boolean;
    hasNext: boolean;
    onStep: (direction: 1 | -1) => void;
    onDismiss: () => void;
    onTap: () => void;
    onZoomChange: (zoomed: boolean) => void;
  }
) {
  const trackX = useMotionValue(0);
  const pullY = useMotionValue(0);
  const scale = useMotionValue(1);
  const panX = useMotionValue(0);
  const panY = useMotionValue(0);
  const reduced = useReducedMotion();
  const gesture = useRef({
    pointers: new Map<number, Point>(),
    mode: null as null | "swipe" | "pull" | "pan" | "pinch",
    start: { x: 0, y: 0, time: 0 },
    pan: { x: 0, y: 0 },
    pinch: { distance: 1, scale: 1 },
    lastTap: 0,
    tapTimer: undefined as ReturnType<typeof setTimeout> | undefined,
    finishSlide: null as (() => void) | null,
  });

  const settle = { duration: reduced ? 0 : 0.28, ease: EASE };

  const limits = (zoom: number) => {
    const view = stage.current!.getBoundingClientRect();
    const media = stage.current!.querySelector<HTMLElement>("[data-viewer-media]");
    return {
      x: Math.max(0, ((media?.offsetWidth ?? view.width) * zoom - view.width) / 2),
      y: Math.max(0, ((media?.offsetHeight ?? view.height) * zoom - view.height) / 2),
    };
  };

  const zoomTo = (target: number, at?: Point, smooth = false) => {
    if (!options.zoomable || !stage.current) return;
    const view = stage.current.getBoundingClientRect();
    const zoom = clamp(target, 1, MAX_ZOOM);
    const centre = at
      ? { x: at.x - view.left - view.width / 2, y: at.y - view.top - view.height / 2 }
      : { x: 0, y: 0 };
    const factor = zoom / scale.get();
    const limit = limits(zoom);
    const x = clamp(centre.x - (centre.x - panX.get()) * factor, -limit.x, limit.x);
    const y = clamp(centre.y - (centre.y - panY.get()) * factor, -limit.y, limit.y);
    if (smooth) {
      animate(scale, zoom, settle);
      animate(panX, x, settle);
      animate(panY, y, settle);
    } else {
      scale.set(zoom);
      panX.set(x);
      panY.set(y);
    }
    options.onZoomChange(zoom > 1);
  };

  const resetZoom = () => {
    scale.jump(1);
    panX.jump(0);
    panY.jump(0);
    options.onZoomChange(false);
  };

  const toggleZoom = (at?: Point) => zoomTo(scale.get() > 1 ? 1 : 2.5, at, true);

  const beginPinch = () => {
    const [a, b] = [...gesture.current.pointers.values()] as [Point, Point];
    gesture.current.mode = "pinch";
    gesture.current.pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, scale: scale.get() };
  };

  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      const g = gesture.current;
      if (e.button !== 0) return;
      if ((e.target as Element).closest("button, a, input, select, [data-no-swipe]")) return;
      // A new touch during a slide lands it at once, so quick swipes don't get lost.
      g.finishSlide?.();
      g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (g.pointers.size === 2 && options.zoomable) beginPinch();
      if (g.pointers.size === 1) {
        g.mode = null;
        g.start = { x: e.clientX, y: e.clientY, time: e.timeStamp };
        g.pan = { x: panX.get(), y: panY.get() };
      }
    },
    onPointerMove: (e: React.PointerEvent) => {
      const g = gesture.current;
      if (!g.pointers.has(e.pointerId)) return;
      g.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (g.mode === "pinch" && g.pointers.size === 2) {
        const [a, b] = [...g.pointers.values()] as [Point, Point];
        zoomTo((g.pinch.scale * Math.hypot(a.x - b.x, a.y - b.y)) / g.pinch.distance, {
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
        });
        return;
      }
      const dx = e.clientX - g.start.x;
      const dy = e.clientY - g.start.y;
      if (!g.mode && Math.hypot(dx, dy) > 8) {
        if (scale.get() > 1) g.mode = "pan";
        else if (Math.abs(dx) > Math.abs(dy)) g.mode = "swipe";
        else if (dy > 0 && e.pointerType !== "mouse") g.mode = "pull";
        if (g.mode) e.currentTarget.setPointerCapture(e.pointerId);
      }
      if (g.mode === "swipe") {
        const open = dx < 0 ? options.hasNext : options.hasPrev;
        trackX.set(open ? dx : dx * 0.25);
      } else if (g.mode === "pull") {
        pullY.set(Math.max(0, dy));
      } else if (g.mode === "pan") {
        const limit = limits(scale.get());
        panX.set(clamp(g.pan.x + dx, -limit.x, limit.x));
        panY.set(clamp(g.pan.y + dy, -limit.y, limit.y));
      }
    },
    onPointerUp: (e: React.PointerEvent) => {
      const g = gesture.current;
      if (!g.pointers.delete(e.pointerId)) return;
      const dx = e.clientX - g.start.x;
      const dy = e.clientY - g.start.y;
      const speed = Math.abs(dx) / Math.max(1, e.timeStamp - g.start.time);

      if (g.mode === "pinch") {
        const rest = [...g.pointers.values()][0];
        g.mode = rest && scale.get() > 1 ? "pan" : null;
        if (rest) {
          g.start = { ...rest, time: e.timeStamp };
          g.pan = { x: panX.get(), y: panY.get() };
        }
        return;
      }
      if (g.mode === "swipe") {
        const direction = dx < 0 ? 1 : -1;
        const far = Math.abs(dx) > (stage.current?.clientWidth ?? 400) * 0.22;
        const allowed = direction === 1 ? options.hasNext : options.hasPrev;
        if (allowed && (far || speed > 0.5)) options.onStep(direction);
        else animate(trackX, 0, settle);
      } else if (g.mode === "pull") {
        if (dy > 120) options.onDismiss();
        else animate(pullY, 0, settle);
      } else if (!g.mode && e.pointerType !== "mouse" && options.zoomable) {
        clearTimeout(g.tapTimer);
        if (e.timeStamp - g.lastTap < 300) {
          g.lastTap = 0;
          toggleZoom({ x: e.clientX, y: e.clientY });
        } else {
          g.lastTap = e.timeStamp;
          g.tapTimer = setTimeout(options.onTap, 300);
        }
      }
      g.mode = null;
    },
    onPointerCancel: (e: React.PointerEvent) => {
      gesture.current.pointers.delete(e.pointerId);
      gesture.current.mode = null;
      animate(trackX, 0, settle);
      animate(pullY, 0, settle);
    },
    onDoubleClick: (e: React.MouseEvent) => {
      // Touch double-taps are handled above; this is the mouse.
      if ((e.nativeEvent as PointerEvent).pointerType === "touch") return;
      if (!(e.target as Element).closest("button, a, [data-no-swipe]")) {
        toggleZoom({ x: e.clientX, y: e.clientY });
      }
    },
  };

  // Trackpad pinch arrives as ctrl+wheel. React's wheel listener is passive, so attach directly.
  const onWheel = useEffectEvent((e: WheelEvent) => {
    if (!options.zoomable || (!e.ctrlKey && scale.get() === 1)) return;
    e.preventDefault();
    if (e.ctrlKey) {
      zoomTo(scale.get() * Math.exp(-e.deltaY / 120), { x: e.clientX, y: e.clientY });
    } else {
      const limit = limits(scale.get());
      panX.set(clamp(panX.get() - e.deltaX, -limit.x, limit.x));
      panY.set(clamp(panY.get() - e.deltaY, -limit.y, limit.y));
    }
  });
  useEffect(() => {
    const el = stage.current;
    el?.addEventListener("wheel", onWheel, { passive: false });
    return () => el?.removeEventListener("wheel", onWheel);
  }, [stage]);

  /**
   * Slides the strip one memory over, then resolves so the caller can commit the change. Always
   * resolves: an interrupted animation never reports back, which would leave the viewer stuck.
   */
  const slide = (direction: 1 | -1) =>
    new Promise<void>((resolve) => {
      const width = (stage.current?.clientWidth ?? 0) + SLIDE_GAP;
      const animation = animate(trackX, -direction * width, settle);
      const finish = () => {
        clearTimeout(timer);
        animation.stop();
        gesture.current.finishSlide = null;
        resolve();
      };
      const timer = setTimeout(finish, settle.duration * 1000);
      gesture.current.finishSlide = finish;
    });

  return { handlers, trackX, pullY, scale, panX, panY, zoomTo, toggleZoom, resetZoom, slide };
}

export const SLIDE_GAP = 24;
