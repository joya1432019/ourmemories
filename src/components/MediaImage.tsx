"use client";

import { cn } from "@/lib/format";

/** An image that fades in once decoded. Marks the DOM directly so a grid never re-renders for it. */
export function MediaImage({
  src,
  alt,
  className,
  eager = false,
  onError,
}: {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
  onError?: () => void;
}) {
  const reveal = (img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 0) img.dataset.loaded = "";
  };
  return (
    <img
      key={src}
      ref={reveal}
      src={src}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      draggable={false}
      onLoad={(e) => reveal(e.currentTarget)}
      onError={onError}
      className={cn("reveal absolute inset-0 size-full object-cover", className)}
    />
  );
}
