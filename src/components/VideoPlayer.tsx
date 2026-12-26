"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  AlertCircle,
  LoaderCircle,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { MediaItem } from "@/types/api";
import { cn, displayName, formatDuration } from "@/lib/format";

const SPEEDS = [0.5, 1, 1.25, 1.5, 2];
const HIDE_AFTER_MS = 2600;

/** Streams through our authenticated Range proxy; the browser never sees a Google URL. */
export function VideoPlayer({ item }: { item: MediaItem }) {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(item.durationSeconds ?? 0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);

  const wake = () => {
    setShowControls(true);
    clearTimeout(idle.current);
    idle.current = setTimeout(() => {
      if (video.current && !video.current.paused) setShowControls(false);
    }, HIDE_AFTER_MS);
  };

  const togglePlay = () => {
    const el = video.current;
    if (!el) return;
    // A rejected play() (autoplay policy, aborted load) leaves the button showing "play".
    if (el.paused) el.play().catch(() => undefined);
    else el.pause();
    wake();
  };

  const seekTo = (seconds: number) => {
    const el = video.current;
    if (!el || !Number.isFinite(el.duration)) return;
    el.currentTime = Math.min(el.duration, Math.max(0, seconds));
    setTime(el.currentTime);
    wake();
  };

  const toggleMute = () => {
    if (video.current) video.current.muted = !video.current.muted;
  };

  const stepSpeed = (step: number) => {
    const next = SPEEDS[SPEEDS.indexOf(speed) + step];
    if (video.current && next) video.current.playbackRate = next;
  };

  const toggleFullscreen = () => {
    const el = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (frame.current?.requestFullscreen) void frame.current.requestFullscreen();
    else el?.webkitEnterFullscreen?.(); // iPhone only allows the video element itself
  };

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target as HTMLElement;
    if (target.closest("input:not([type=range]), textarea, [role=menu]")) return;
    const onButton = target.closest("button, a, select");
    const actions: Record<string, () => void> = {
      k: togglePlay,
      j: () => seekTo(time - 10),
      l: () => seekTo(time + 10),
      m: toggleMute,
      f: toggleFullscreen,
      ">": () => stepSpeed(1),
      "<": () => stepSpeed(-1),
      ...(!onButton && { " ": togglePlay }),
    };
    const action = actions[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!action) return;
    e.preventDefault();
    action();
  });

  useEffect(() => {
    const onFullscreen = () => setFullscreen(document.fullscreenElement === frame.current);
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFullscreen);
      clearTimeout(idle.current);
    };
  }, []);

  if (failed) {
    return (
      <div role="alert" className="absolute inset-0 grid place-items-center p-8 text-center">
        <div>
          <AlertCircle className="mx-auto size-7 text-ink-2" strokeWidth={1.5} />
          <p className="t-heading mt-4">This video won’t play here</p>
          <p className="mx-auto mt-2 max-w-sm text-ink-2">
            Your browser may not support its format, or the connection dropped. The original is safe.
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <button type="button" className="btn btn-quiet" onClick={() => setFailed(false)}>
              Try again
            </button>
            <a href={item.downloadUrl} className="btn btn-primary">
              Download original
            </a>
          </div>
        </div>
      </div>
    );
  }

  const percent = (value: number) => (duration ? `${Math.min(100, (value / duration) * 100)}%` : "0%");

  return (
    <div
      ref={frame}
      className={cn("absolute inset-0 flex items-center justify-center", !showControls && "cursor-none")}
      onPointerMove={(e) => e.pointerType === "mouse" && wake()}
    >
      <video
        ref={video}
        src={item.streamUrl}
        poster={`${item.thumbnailUrl}?size=large`}
        aria-label={displayName(item.fileName)}
        playsInline
        preload="metadata"
        className="size-full object-contain"
        onClick={(e) => {
          // Touch: first tap brings the controls back; mouse: click plays and pauses.
          if ((e.nativeEvent as PointerEvent).pointerType === "touch" && !showControls) wake();
          else togglePlay();
        }}
        onDoubleClick={toggleFullscreen}
        onPlay={() => setPlaying(true)}
        onPause={() => {
          setPlaying(false);
          setShowControls(true);
        }}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onCanPlay={() => setWaiting(false)}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration);
          setWaiting(false);
        }}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onProgress={(e) => {
          const ranges = e.currentTarget.buffered;
          if (ranges.length) setBuffered(ranges.end(ranges.length - 1));
        }}
        onVolumeChange={(e) => {
          setVolume(e.currentTarget.volume);
          setMuted(e.currentTarget.muted);
        }}
        onRateChange={(e) => setSpeed(e.currentTarget.playbackRate)}
        onError={() => setFailed(true)}
      />

      {waiting && (
        <LoaderCircle
          className="pointer-events-none absolute size-9 animate-spin text-white/80"
          aria-label="Loading video"
        />
      )}
      {!playing && !waiting && (
        <button
          type="button"
          aria-label="Play"
          onClick={togglePlay}
          className="absolute grid size-18 place-items-center rounded-full bg-black/45 text-white transition-transform hover:scale-105"
        >
          <Play className="ml-1 size-7 fill-current" />
        </button>
      )}

      <div
        data-no-swipe
        className={cn(
          "absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 to-transparent px-3 pb-2 pt-14 transition-opacity duration-300 sm:px-5",
          !showControls && "pointer-events-none opacity-0 focus-within:pointer-events-auto focus-within:opacity-100"
        )}
      >
        <input
          type="range"
          className="scrub block w-full"
          aria-label="Seek"
          aria-valuetext={`${formatDuration(time)} of ${formatDuration(duration)}`}
          min={0}
          max={duration || 1}
          step={0.1}
          value={Math.min(time, duration || 1)}
          onChange={(e) => seekTo(Number(e.target.value))}
          // Left and right scrub here instead of changing memory.
          onKeyDown={(e) => e.key.startsWith("Arrow") && e.stopPropagation()}
          style={{ "--fill": percent(time), "--loaded": percent(buffered) } as React.CSSProperties}
        />
        <div className="flex items-center gap-0.5">
          <button type="button" className="icon-btn text-ink" aria-label={playing ? "Pause" : "Play"} onClick={togglePlay}>
            {playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
          </button>
          <button type="button" className="icon-btn text-ink" aria-label="Back 10 seconds" onClick={() => seekTo(time - 10)}>
            <RotateCcw className="size-[1.15rem]" />
          </button>
          <button type="button" className="icon-btn text-ink" aria-label="Forward 10 seconds" onClick={() => seekTo(time + 10)}>
            <RotateCw className="size-[1.15rem]" />
          </button>
          <span className="ml-2 whitespace-nowrap text-sm tabular-nums">
            {formatDuration(time)}
            <span className="text-ink-2"> / {formatDuration(duration)}</span>
          </span>

          <span className="ml-auto" />
          <button type="button" className="icon-btn text-ink" aria-label={muted ? "Unmute" : "Mute"} onClick={toggleMute}>
            {muted || volume === 0 ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </button>
          {/* iOS ignores volume set by a page, so touch devices keep only mute. */}
          <input
            type="range"
            className="scrub w-20 [@media(hover:none)]:hidden"
            aria-label="Volume"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onKeyDown={(e) => e.key.startsWith("Arrow") && e.stopPropagation()}
            onChange={(e) => {
              if (!video.current) return;
              video.current.volume = Number(e.target.value);
              video.current.muted = false;
            }}
            style={{ "--fill": `${(muted ? 0 : volume) * 100}%`, "--loaded": "0%" } as React.CSSProperties}
          />
          <select
            aria-label="Playback speed"
            value={speed}
            onChange={(e) => {
              if (video.current) video.current.playbackRate = Number(e.target.value);
            }}
            className="ml-1 h-10 appearance-none rounded-lg bg-transparent px-2 text-center text-sm tabular-nums hover:bg-white/10"
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s} className="bg-raised">
                {s}×
              </option>
            ))}
          </select>
          <button
            type="button"
            className="icon-btn text-ink"
            aria-label={fullscreen ? "Exit full screen" : "Full screen"}
            onClick={toggleFullscreen}
          >
            {fullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
