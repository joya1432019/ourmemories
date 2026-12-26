"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Check, X } from "lucide-react";

type ToastTone = "success" | "error";
type Toast = (message: string, tone?: ToastTone) => void;

const ToastContext = createContext<Toast>(() => undefined);

export function useToast() {
  return useContext(ToastContext);
}

let nextToastId = 1;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; tone: ToastTone; message: string }[]>([]);
  const layer = useRef<HTMLDivElement>(null);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback<Toast>(
    (message, tone = "success") => {
      const id = nextToastId++;
      setToasts((prev) => [...prev.slice(-2), { id, tone, message }]);
      setTimeout(() => dismiss(id), tone === "error" ? 6000 : 3200);
    },
    [dismiss]
  );

  // Re-showing the popover lifts it above any dialog opened since.
  useEffect(() => {
    const el = layer.current;
    if (!el) return;
    if (el.matches(":popover-open")) el.hidePopover();
    el.showPopover();
  }, [toasts]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        ref={layer}
        popover="manual"
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-auto top-[max(1rem,env(safe-area-inset-top))] m-0 w-auto overflow-visible bg-transparent px-4 sm:bottom-[calc(5.25rem+env(safe-area-inset-bottom))] sm:top-auto lg:bottom-6"
      >
        <div className="flex flex-col items-center gap-2">
          <AnimatePresence mode="popLayout">
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-auto flex max-w-md items-center gap-3 rounded-lg bg-ink py-2.5 pl-4 pr-2 text-sm text-canvas shadow-2xl"
              >
                {t.tone === "error" ? (
                  <AlertCircle className="size-4 shrink-0" />
                ) : (
                  <Check className="size-4 shrink-0" />
                )}
                <span>{t.message}</span>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  aria-label="Dismiss"
                  className="grid size-8 shrink-0 place-items-center rounded-md opacity-60 hover:opacity-100"
                >
                  <X className="size-4" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </ToastContext.Provider>
  );
}
