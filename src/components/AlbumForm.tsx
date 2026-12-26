"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/api-client";
import { Dialog, DialogActions } from "./Dialog";

export interface AlbumDetails {
  name: string;
  description: string | null;
}

export function AlbumFormDialog({
  open,
  title,
  submitLabel,
  initial,
  onSubmit,
  onClose,
}: {
  open: boolean;
  title: string;
  submitLabel: string;
  initial?: AlbumDetails;
  onSubmit: (details: AlbumDetails) => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        name: String(data.get("name")).trim(),
        description: String(data.get("description")).trim() || null,
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title={title} locked={busy}>
      <form onSubmit={submit}>
        <div className="space-y-4 px-6 pt-4">
          <div>
            <label htmlFor="album-name" className="mb-1.5 block text-sm text-ink-2">
              Name
            </label>
            <input
              id="album-name"
              name="name"
              data-autofocus
              required
              pattern=".*\S.*"
              title="Give the album a name"
              maxLength={120}
              defaultValue={initial?.name}
              className="field"
            />
          </div>
          <div>
            <label htmlFor="album-description" className="mb-1.5 block text-sm text-ink-2">
              Description <span className="text-ink-3">(optional)</span>
            </label>
            <textarea
              id="album-description"
              name="description"
              rows={3}
              maxLength={500}
              defaultValue={initial?.description ?? ""}
              className="field resize-none"
            />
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
            {busy ? "Saving…" : submitLabel}
          </button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
