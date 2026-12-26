"use client";

import { Dialog } from "./Dialog";

const GROUPS: [string, [string, string][]][] = [
  [
    "Anywhere",
    [
      ["⌘K or /", "Search"],
      ["U", "Add memories"],
      ["?", "This list"],
    ],
  ],
  [
    "Viewing a memory",
    [
      ["← →", "Previous, next"],
      ["H", "Favorite"],
      ["I", "Details"],
      ["D", "Download"],
      ["S", "Slideshow"],
      ["+ − 0", "Zoom in, out, reset"],
      ["Delete", "Move to Trash"],
      ["Esc", "Close"],
    ],
  ],
  [
    "Watching a video",
    [
      ["Space or K", "Play, pause"],
      ["J L", "Back, forward 10 seconds"],
      ["M", "Mute"],
      ["F", "Full screen"],
      ["< >", "Slower, faster"],
    ],
  ],
];

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Keyboard shortcuts">
      <div className="space-y-6 overflow-y-auto px-6 pb-7 pt-4">
        {GROUPS.map(([title, keys]) => (
          <section key={title}>
            <h3 className="mb-1.5 text-sm text-ink-3">{title}</h3>
            <dl>
              {keys.map(([key, action]) => (
                <div key={key} className="flex justify-between py-1">
                  <dt>{action}</dt>
                  <dd className="text-ink-2">{key}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
