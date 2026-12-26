"use client";

import { useState } from "react";
import { api, errorMessage } from "@/lib/api-client";
import { Dialog, DialogActions } from "./Dialog";
import { useToast } from "./ToastProvider";

export function SpecialDateDialog({
  open,
  onClose,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  onAdded: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const title = String(data.get("title")).trim();
    setBusy(true);
    setError(null);
    try {
      await api("/api/special-dates", {
        method: "POST",
        json: { title, date: data.get("date"), note: String(data.get("note")).trim() || null },
      });
      toast(`${title} added`);
      onAdded();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="A date to remember" locked={busy}>
      <form onSubmit={submit}>
        <div className="space-y-4 px-6 pt-4">
          <div>
            <label htmlFor="date-title" className="mb-1.5 block text-sm text-ink-2">
              What happened
            </label>
            <input
              id="date-title"
              name="title"
              data-autofocus
              required
              pattern=".*\S.*"
              title="Say what happened"
              maxLength={120}
              className="field"
            />
          </div>
          <div>
            <label htmlFor="date-day" className="mb-1.5 block text-sm text-ink-2">
              Date
            </label>
            <input id="date-day" name="date" type="date" required className="field" />
          </div>
          <div>
            <label htmlFor="date-note" className="mb-1.5 block text-sm text-ink-2">
              Note <span className="text-ink-3">(optional)</span>
            </label>
            <textarea id="date-note" name="note" rows={3} maxLength={400} className="field resize-none" />
          </div>
          {error && (
            <p role="alert" className="text-wine-ink">
              {error}
            </p>
          )}
        </div>
        <DialogActions>
          <button type="button" className="btn btn-quiet" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Add date"}
          </button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
