"use client";

import { useState } from "react";
import { api, errorMessage } from "@/lib/api-client";
import { useToast } from "./ToastProvider";

export function PasswordForm({ onChanged }: { onChanged: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError(null);
    try {
      await api("/api/auth/password", {
        method: "POST",
        json: {
          currentPassword: data.get("current"),
          newPassword: data.get("next"),
          signOutOtherSessions: data.get("others") === "on",
        },
      });
      form.reset();
      toast("Password changed");
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-sm space-y-4">
      <div>
        <label htmlFor="current-password" className="mb-1.5 block text-sm text-ink-2">
          Current password
        </label>
        <input id="current-password" name="current" type="password" required autoComplete="current-password" className="field" />
      </div>
      <div>
        <label htmlFor="new-password" className="mb-1.5 block text-sm text-ink-2">
          New password
        </label>
        <input
          id="new-password"
          name="next"
          type="password"
          required
          minLength={10}
          autoComplete="new-password"
          aria-describedby="password-rules"
          className="field"
        />
        <p id="password-rules" className="mt-1.5 text-sm text-ink-3">
          At least 10 characters, with upper and lower case letters and a number.
        </p>
      </div>
      <label className="flex items-center gap-3">
        <input name="others" type="checkbox" defaultChecked className="size-4 accent-champagne" />
        Sign out my other devices
      </label>
      {error && (
        <p role="alert" className="text-wine-ink">
          {error}
        </p>
      )}
      <button className="btn btn-quiet" disabled={busy}>
        {busy ? "Changing…" : "Change password"}
      </button>
    </form>
  );
}
