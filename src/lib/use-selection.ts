"use client";

import { useState } from "react";

/** Multi-select over an ordered list, with shift-click ranges. */
export function useSelection(orderedIds: string[]) {
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);

  // Items can leave the list while selected (deleted in the viewer, for example).
  const ids = orderedIds.filter((id) => picked.has(id));

  return {
    selecting,
    ids,
    has: (id: string) => picked.has(id),
    start: () => setSelecting(true),
    stop: () => {
      setSelecting(false);
      setPicked(new Set());
      setAnchor(null);
    },
    selectAll: () => setPicked(new Set(orderedIds)),
    toggle: (id: string, range = false) => {
      setSelecting(true);
      setAnchor(id);
      setPicked((prev) => {
        const next = new Set(prev);
        const from = range && anchor ? orderedIds.indexOf(anchor) : -1;
        if (from >= 0) {
          const to = orderedIds.indexOf(id);
          for (const each of orderedIds.slice(Math.min(from, to), Math.max(from, to) + 1)) {
            next.add(each);
          }
        } else if (!next.delete(id)) {
          next.add(id);
        }
        return next;
      });
    },
  };
}

export type Selection = ReturnType<typeof useSelection>;
