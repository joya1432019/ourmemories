"use client";

import { useEffect, useRef } from "react";
import { LoaderCircle } from "lucide-react";

/** Loads the next page as the end of a list nears, with a button when a request failed. */
export function ListEnd({
  hasMore,
  loading,
  error,
  onVisible,
  onRetry,
}: {
  hasMore: boolean;
  loading: boolean;
  error: string | null;
  onVisible: () => void;
  onRetry: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hasMore || loading || error) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry?.isIntersecting && onVisible(),
      { rootMargin: "1200px" }
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [hasMore, loading, error, onVisible]);

  return (
    <div ref={ref} className="grid min-h-16 place-items-center py-6">
      {error ? (
        <div role="alert" className="flex flex-wrap items-center justify-center gap-4 text-ink-2">
          {error}
          <button type="button" className="btn btn-quiet" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : (
        loading && <LoaderCircle className="size-5 animate-spin text-ink-3" aria-label="Loading more" />
      )}
    </div>
  );
}
