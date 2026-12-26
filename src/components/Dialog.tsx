"use client";

import { useId, useLayoutEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/format";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Blocks closing while work is in flight. */
  locked?: boolean;
  className?: string;
  hideTitle?: boolean;
  children: React.ReactNode;
}

/**
 * Native modal <dialog>: the browser supplies the focus trap, Esc, inert background and focus
 * return. A centred panel on desktop, a bottom sheet on phones.
 */
export function Dialog(props: DialogProps) {
  return <AnimatePresence>{props.open && <DialogFrame {...props} />}</AnimatePresence>;
}

function DialogFrame({ onClose, title, locked, className, hideTitle, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => dialog.close();
  }, []);

  return (
    <motion.dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!locked && e.target === e.currentTarget) onClose();
      }}
      // Browsers may force a close on repeated Esc; keep our state in step.
      onClose={() => ref.current && !ref.current.open && onClose()}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 m-0 flex h-dvh max-h-none w-screen max-w-none items-end justify-center overflow-hidden bg-transparent text-ink sm:items-center sm:p-6"
    >
      <div
        aria-hidden="true"
        onClick={() => !locked && onClose()}
        className="absolute inset-0 bg-black/60"
      />
      <motion.div
        initial={{ y: 28 }}
        animate={{ y: 0 }}
        exit={{ y: 20 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className={cn(
          "relative flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-raised shadow-2xl sm:max-w-md sm:rounded-xl",
          className
        )}
      >
        <header
          className={cn(
            "flex items-center justify-between gap-4 pl-6 pr-3 pt-4",
            hideTitle && "sr-only"
          )}
        >
          <h2 id={titleId} className="t-heading">
            {title}
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            disabled={locked}
            onClick={onClose}
          >
            <X className="size-5" />
          </button>
        </header>
        {children}
      </motion.div>
    </motion.dialog>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog open={open} onClose={onCancel} title={title} locked={loading}>
      <p className="px-6 pt-2 text-ink-2">{description}</p>
      <DialogActions>
        <button
          type="button"
          data-autofocus
          className="btn btn-quiet"
          disabled={loading}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button type="button" className="btn btn-danger" disabled={loading} onClick={onConfirm}>
          {loading ? "Working…" : confirmLabel}
        </button>
      </DialogActions>
    </Dialog>
  );
}

export function DialogActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-2 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 sm:flex sm:justify-end">
      {children}
    </div>
  );
}
