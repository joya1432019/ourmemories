"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, X } from "lucide-react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, loading, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !loading && onCancel()}
            className="absolute inset-0 bg-black/78 backdrop-blur-md"
          />
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 36, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            className="glass-panel-gold pb-safe relative z-10 w-full max-w-md rounded-t-3xl p-6 shadow-2xl sm:rounded-3xl"
          >
            {/* Mobile drag handle indicator */}
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-cream/18 sm:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${
                    destructive
                      ? "border-rose-muted/40 bg-burgundy/45 text-rose-soft"
                      : "border-gold/35 bg-gold/12 text-gold"
                  }`}
                >
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <h3
                  id="confirm-dialog-title"
                  className="font-display text-2xl font-medium tracking-wide text-cream"
                >
                  {title}
                </h3>
              </div>
              <button
                type="button"
                onClick={onCancel}
                disabled={loading}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-stone-warm transition hover:bg-cream/5 hover:text-cream"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-cream-muted">
              {description}
            </p>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
              <button
                type="button"
                onClick={onCancel}
                disabled={loading}
                className="btn-secondary rounded-xl px-4 py-3 text-sm font-medium sm:py-2.5"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={loading}
                className={`rounded-xl px-5 py-3 text-sm font-medium transition active:scale-[0.98] sm:py-2.5 ${
                  destructive
                    ? "border border-rose-muted/45 bg-burgundy text-cream hover:bg-burgundy-glow"
                    : "btn-primary"
                } disabled:opacity-50`}
              >
                {loading ? "Processing..." : confirmLabel}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
