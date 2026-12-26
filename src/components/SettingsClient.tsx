"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Cloud,
  FolderLock,
  KeyRound,
  LogOut,
  ShieldCheck,
  Trash2,
  Unlink,
} from "lucide-react";
import type { ClientUser, DriveStatusPayload } from "@/types/api";
import { formatBytes, formatDate } from "@/lib/format";
import { ConfirmDialog } from "./ConfirmDialog";

const OAUTH_MESSAGES: Record<string, { tone: "ok" | "err"; text: string }> = {
  connected: {
    tone: "ok",
    text: "Shared Google Drive vault connected and OUR_MEMORIES_STORAGE folders provisioned for both users.",
  },
  denied: { tone: "err", text: "Google Drive authorization was cancelled." },
  wrong_account: {
    tone: "err",
    text: "Wrong Google account selected. Please authorize using the designated shared vault owner Google account only.",
  },
  forbidden: {
    tone: "err",
    text: "Only the vault owner account can authorize or change the shared Google Drive connection.",
  },
  missing_refresh_token: {
    tone: "err",
    text: "Google did not return a refresh token. Remove Our Memories access in the owner Google Account security settings and reconnect once.",
  },
  expired: { tone: "err", text: "OAuth session expired. Please try connecting again." },
  invalid_state: { tone: "err", text: "Invalid OAuth security state. Please retry." },
  error: {
    tone: "err",
    text: "Unable to complete Google Drive connection. Verify OAuth client credentials, redirect URI, and Google Test Users / Publish App status.",
  },
};

export function SettingsClient({
  user,
  sessionExpiresAt,
  initialDriveStatus,
  driveCallbackFlag,
}: {
  user: ClientUser;
  sessionExpiresAt: string;
  initialDriveStatus: DriveStatusPayload;
  driveCallbackFlag: string | null;
}) {
  const router = useRouter();
  const [driveStatus, setDriveStatus] = useState(initialDriveStatus);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(
    null
  );
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const callbackNotice = driveCallbackFlag
    ? OAUTH_MESSAGES[driveCallbackFlag] ?? null
    : null;

  const quotaPct =
    driveStatus.quota?.limit && driveStatus.quota.usage
      ? Math.min(
          100,
          Math.round((driveStatus.quota.usage / driveStatus.quota.limit) * 100)
        )
      : null;

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwBusy(true);
    setPwMsg(null);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          signOutOtherSessions: signOutOthers,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to update password.");
      setCurrentPassword("");
      setNewPassword("");
      setPwMsg({ tone: "ok", text: "Password updated successfully." });
    } catch (err) {
      setPwMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "Password change failed.",
      });
    } finally {
      setPwBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      const res = await fetch("/api/drive/disconnect", { method: "POST" });
      if (res.ok) {
        setDriveStatus((prev) => ({
          ...prev,
          connected: false,
          accountEmail: null,
          quota: null,
          folders: null,
        }));
      }
    } finally {
      setDisconnecting(false);
      setDisconnectOpen(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-[11px] uppercase tracking-[0.24em] text-gold">
          Preferences &amp; Vault
        </p>
        <h1 className="mt-2 font-display text-4xl font-light tracking-wide text-cream sm:text-5xl">
          Settings
        </h1>
      </div>

      {callbackNotice && (
        <div
          className={`rounded-2xl border px-5 py-3.5 text-sm ${
            callbackNotice.tone === "ok"
              ? "border-gold/35 bg-gold/10 text-gold-soft"
              : "border-rose-muted/35 bg-burgundy-deep/75 text-rose-soft"
          }`}
        >
          {callbackNotice.text}
        </div>
      )}

      {/* Google Drive Storage Connection */}
      <section className="glass-panel-gold rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-gold/30 bg-burgundy-deep/55 text-gold">
              <Cloud className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-2xl text-cream sm:text-3xl">
                  Google Drive Storage
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] ${
                    driveStatus.connected
                      ? "border border-gold/40 bg-gold/15 text-gold-soft"
                      : "border border-rose-muted/35 bg-burgundy-deep/70 text-rose-soft"
                  }`}
                >
                  {driveStatus.connected ? (
                    <>
                      <CheckCircle2 className="h-3 w-3" /> Connected
                    </>
                  ) : (
                    "Disconnected"
                  )}
                </span>
              </div>
              <p className="mt-1 text-sm text-cream-muted">
                Single shared vault (<code className="font-mono text-xs text-cream">OUR_MEMORIES_STORAGE</code>) used by both accounts via least-privilege{" "}
                <code className="font-mono text-xs text-gold-soft">drive.file</code> scope.
              </p>
              {driveStatus.accountEmail ? (
                <p className="mt-2 text-xs text-cream">
                  Vault owner:{" "}
                  <span className="font-mono text-gold-soft">
                    {driveStatus.accountEmail}
                  </span>{" "}
                  <span className="text-stone-warm">(shared automatically — no per-user Google login required)</span>
                </p>
              ) : driveStatus.ownerEmail ? (
                <p className="mt-2 text-xs text-cream-muted">
                  Designated vault owner:{" "}
                  <span className="font-mono text-gold-soft">
                    {driveStatus.ownerEmail}
                  </span>
                </p>
              ) : null}
              {!driveStatus.canManageStorage && !driveStatus.connected && (
                <p className="mt-2 text-xs text-cream-muted">
                  You do not need to connect your personal Google account. Shared uploads activate once the vault owner completes one-time setup.
                </p>
              )}
              {driveStatus.error && !driveStatus.connected && (
                <p className="mt-2 text-xs text-rose-soft">{driveStatus.error}</p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {driveStatus.canManageStorage ? (
              <>
                {driveStatus.configured ? (
                  <a
                    href="/api/drive/oauth/start"
                    className="btn-primary rounded-full px-5 py-2.5 text-xs font-medium"
                  >
                    {driveStatus.connected
                      ? "Reconnect Owner Vault"
                      : "Authorize Shared Vault (One-Time)"}
                  </a>
                ) : (
                  <span className="rounded-full border border-cream/10 px-4 py-2 text-xs text-stone-warm">
                    Set GOOGLE_CLIENT_ID &amp; SECRET
                  </span>
                )}
                {driveStatus.connected && (
                  <button
                    type="button"
                    onClick={() => setDisconnectOpen(true)}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs text-rose-soft"
                  >
                    <Unlink className="h-3.5 w-3.5" />
                    Disconnect
                  </button>
                )}
              </>
            ) : (
              <span className="rounded-full border border-cream/10 px-4 py-2 text-xs text-cream-muted">
                {driveStatus.connected
                  ? "Shared storage active"
                  : "Managed by vault owner"}
              </span>
            )}
          </div>
        </div>

        {/* Quota Bar */}
        {driveStatus.quota && (
          <div className="mt-6 rounded-2xl border border-cream/8 bg-obsidian/55 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-cream-muted">
                Used: <strong className="text-cream">{formatBytes(driveStatus.quota.usage)}</strong>
                {driveStatus.quota.usageInDriveTrash
                  ? ` (${formatBytes(driveStatus.quota.usageInDriveTrash)} in Trash)`
                  : ""}
              </span>
              {driveStatus.quota.limit && (
                <span className="text-stone-warm">
                  Quota: {formatBytes(driveStatus.quota.limit)}
                </span>
              )}
            </div>
            {quotaPct !== null && (
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-cream/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-burgundy-glow to-gold"
                  style={{ width: `${quotaPct}%` }}
                />
              </div>
            )}
          </div>
        )}

        {/* Provisioned Private Folder IDs */}
        {driveStatus.folders && (
          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: "Root", id: driveStatus.folders.rootFolderId },
              { label: "Photos", id: driveStatus.folders.photosFolderId },
              { label: "Videos", id: driveStatus.folders.videosFolderId },
              { label: "Albums", id: driveStatus.folders.albumsFolderId },
              { label: "Thumbnails", id: driveStatus.folders.thumbnailsFolderId },
            ].map((f) => (
              <div
                key={f.label}
                className="rounded-xl border border-cream/8 bg-obsidian/50 px-3 py-2.5"
              >
                <p className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-stone-warm">
                  <FolderLock className="h-3 w-3 text-gold/75" />
                  {f.label}
                </p>
                <p className="mt-1 truncate font-mono text-[11px] text-cream-muted">
                  {f.id}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Account Details & Logout */}
        <section className="glass-panel rounded-3xl p-6 sm:p-7">
          <h2 className="font-display text-2xl text-cream">Account Details</h2>
          <dl className="mt-5 space-y-4 text-sm">
            <div className="flex justify-between border-b border-cream/6 pb-3">
              <dt className="text-stone-warm">Display Name</dt>
              <dd className="font-medium text-cream">{user.displayName}</dd>
            </div>
            <div className="flex justify-between border-b border-cream/6 pb-3">
              <dt className="text-stone-warm">Username</dt>
              <dd className="font-mono text-cream-muted">@{user.username}</dd>
            </div>
            <div className="flex justify-between border-b border-cream/6 pb-3">
              <dt className="text-stone-warm">Account Created</dt>
              <dd className="text-cream-muted">{formatDate(user.createdAt)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-stone-warm">Session Expires</dt>
              <dd className="text-cream-muted">{formatDate(sessionExpiresAt)}</dd>
            </div>
          </dl>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <Link
              href="/trash"
              className="btn-secondary inline-flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm text-cream"
            >
              <Trash2 className="h-4 w-4 text-gold" />
              Trash &amp; Recovery
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="btn-secondary inline-flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm text-rose-soft"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </section>

        {/* Change Password */}
        <section className="glass-panel rounded-3xl p-6 sm:p-7">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-gold" />
            <h2 className="font-display text-2xl text-cream">Change Password</h2>
          </div>

          <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
            {pwMsg && (
              <p
                className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                  pwMsg.tone === "ok"
                    ? "border-gold/35 bg-gold/10 text-gold-soft"
                    : "border-rose-muted/35 bg-burgundy-deep/75 text-rose-soft"
                }`}
              >
                {pwMsg.text}
              </p>
            )}

            <div>
              <label className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-cream-muted">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                className="input-editorial w-full rounded-xl px-4 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-cream-muted">
                New Password
              </label>
              <input
                type="password"
                required
                minLength={10}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Min 10 chars, upper/lower/number"
                className="input-editorial w-full rounded-xl px-4 py-2.5 text-sm"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-cream-muted">
              <input
                type="checkbox"
                checked={signOutOthers}
                onChange={(e) => setSignOutOthers(e.target.checked)}
                className="h-4 w-4 accent-gold"
              />
              Sign out other active sessions
            </label>

            <button
              type="submit"
              disabled={pwBusy}
              className="btn-primary w-full rounded-xl py-2.5 text-sm font-medium"
            >
              {pwBusy ? "Updating..." : "Update Password"}
            </button>
          </form>
        </section>
      </div>

      {/* Application Info & Security Posture */}
      <section className="glass-panel rounded-3xl p-6 sm:p-7">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-gold" />
          <h2 className="font-display text-2xl text-cream">Security &amp; Architecture</h2>
        </div>
        <div className="mt-4 grid gap-3 text-xs text-cream-muted sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border border-cream/8 bg-obsidian/45 p-3.5">
            <p className="font-medium text-cream">Strict 2-Account Cap</p>
            <p className="mt-1 text-stone-warm">Enforced via database trigger; zero public signup endpoints exist.</p>
          </div>
          <div className="rounded-xl border border-cream/8 bg-obsidian/45 p-3.5">
            <p className="font-medium text-cream">Encrypted OAuth Vault</p>
            <p className="mt-1 text-stone-warm">Refresh tokens and upload URIs encrypted with AES-256-GCM at rest in PostgreSQL.</p>
          </div>
          <div className="rounded-xl border border-cream/8 bg-obsidian/45 p-3.5">
            <p className="font-medium text-cream">Private Proxied Media</p>
            <p className="mt-1 text-stone-warm">All image views, Range video streams, and downloads require a live HTTP-only session.</p>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={disconnectOpen}
        title="Disconnect Google Drive?"
        description="This revokes and removes the stored OAuth credentials from PostgreSQL. Your files in Google Drive and metadata records remain untouched."
        confirmLabel="Disconnect"
        destructive
        loading={disconnecting}
        onConfirm={handleDisconnect}
        onCancel={() => !disconnecting && setDisconnectOpen(false)}
      />
    </div>
  );
}
