"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, use, useState } from "react";
import type { ClientUser, DriveStatusPayload, SessionInfo } from "@/types/api";
import { api, errorMessage } from "@/lib/api-client";
import { cn } from "@/lib/format";
import { LAYOUTS, SORTS, SORT_LABELS, savePref, type Prefs, type Theme } from "@/lib/prefs";
import { forgetViewed } from "@/lib/recently-viewed";
import { StorageMeter } from "./DriveNotice";
import { PasswordForm } from "./PasswordForm";
import { useDates } from "./TimeZone";
import { useToast } from "./ToastProvider";

const OAUTH_MESSAGES: Record<string, string> = {
  connected: "Google Drive is connected. Both of you can add memories now.",
  denied: "Google Drive wasn’t connected because access was declined.",
  wrong_account: "That was a different Google account. Choose the one that owns our storage.",
  forbidden: "Only the account that manages storage can connect Google Drive.",
  missing_refresh_token:
    "Google didn’t grant lasting access. Remove Our Memories under third-party access in your Google Account, then connect again.",
  expired: "That took too long. Connect again.",
  invalid_state: "That sign-in couldn’t be verified. Connect again.",
  error:
    "Google Drive couldn’t be connected. Check the client ID, secret and redirect address in the Google Cloud project.",
};

const THEME_LABELS: Record<Theme, string> = { dark: "Dark", light: "Light", system: "Match device" };

export function SettingsClient({
  user,
  prefs,
  sessions,
  sessionExpiresAt,
  drive,
  driveFlag,
}: {
  user: ClientUser;
  prefs: Prefs;
  sessions: SessionInfo[];
  sessionExpiresAt: string;
  drive: Promise<DriveStatusPayload>;
  driveFlag: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const dates = useDates();
  const [theme, setTheme] = useState(prefs.theme);
  const [layout, setLayout] = useState(prefs.layout);
  const [name, setName] = useState(user.displayName);
  const [ending, setEnding] = useState<string | null>(null);
  const driveMessage = driveFlag && OAUTH_MESSAGES[driveFlag];

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/api/auth/me", { method: "PATCH", json: { displayName: name.trim() } });
      toast("Name saved");
      router.refresh();
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  };

  const endSession = async (id: string) => {
    setEnding(id);
    try {
      await api(`/api/auth/sessions/${id}`, { method: "DELETE" });
      toast("Signed out on that device");
      router.refresh();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setEnding(null);
    }
  };

  const signOut = async () => {
    try {
      await api("/api/auth/logout", { method: "POST" });
      forgetViewed();
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load drops every cached private page
      window.location.assign("/");
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  };

  return (
    <div className="page max-w-5xl">
      <h1 className="t-title mb-4">Settings</h1>
      {driveMessage && (
        <p
          role="status"
          className={cn("mt-6 rounded-lg px-5 py-4", driveFlag === "connected" ? "bg-ink/8" : "bg-wine text-on-wine")}
        >
          {driveMessage}
        </p>
      )}

      <Group title="You">
        <form onSubmit={saveName} className="flex max-w-sm items-end gap-2">
          <div className="flex-1">
            <label htmlFor="display-name" className="mb-1.5 block text-sm text-ink-2">
              Name
            </label>
            <input
              id="display-name"
              className="field"
              value={name}
              maxLength={60}
              required
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <button className="btn btn-quiet min-h-11" disabled={!name.trim() || name.trim() === user.displayName}>
            Save
          </button>
        </form>
        <p className="mt-4 text-ink-2">
          You sign in as <span className="text-ink">{user.username}</span>. Here since{" "}
          {dates.date(user.createdAt, { month: "long", year: "numeric" })}.
        </p>
      </Group>

      <Group title="Appearance" note="Saved on this device">
        <Choice
          label="Theme"
          value={theme}
          options={Object.entries(THEME_LABELS) as [Theme, string][]}
          onChange={(value) => {
            setTheme(value);
            savePref("theme", value);
            document.documentElement.dataset.theme = value;
          }}
        />
        <div className="mt-6">
          <Choice
            label="Photo layout"
            value={layout}
            options={LAYOUTS.map((l) => [l, l[0]!.toUpperCase() + l.slice(1)])}
            onChange={(value) => {
              setLayout(value);
              savePref("layout", value);
            }}
          />
        </div>
        <div className="mt-6 max-w-56">
          <label htmlFor="default-sort" className="mb-1.5 block text-sm text-ink-2">
            Sort library by
          </label>
          <select
            id="default-sort"
            className="field"
            defaultValue={prefs.sort}
            onChange={(e) => savePref("sort", e.target.value)}
          >
            {SORTS.map((sort) => (
              <option key={sort} value={sort}>
                {SORT_LABELS[sort]}
              </option>
            ))}
          </select>
        </div>
      </Group>

      <Group title="Storage" id="storage">
        <Suspense fallback={<div className="skeleton h-12 max-w-sm" />}>
          <Storage drive={drive} />
        </Suspense>
        <Link href="/trash" className="btn btn-quiet mt-6">
          Open Trash
        </Link>
      </Group>

      <Group title="Signed in" note="Your account only">
        <ul className="-mt-2">
          {sessions.map((session) => (
            <li key={session.id} className="flex items-center justify-between gap-4 py-2.5">
              <div>
                <p>{session.device}</p>
                <p className="text-sm text-ink-3" suppressHydrationWarning>
                  {session.current
                    ? `This device, until ${dates.date(sessionExpiresAt)}`
                    : `Last used ${dates.relative(session.lastSeenAt).toLowerCase()}`}
                </p>
              </div>
              {!session.current && (
                <button
                  type="button"
                  className="btn btn-quiet"
                  disabled={ending !== null}
                  onClick={() => void endSession(session.id)}
                >
                  Sign out
                </button>
              )}
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn-danger mt-5" onClick={() => void signOut()}>
          Sign out of this device
        </button>
      </Group>

      <Group title="Password">
        <PasswordForm onChanged={() => router.refresh()} />
      </Group>

      <Group title="Privacy">
        <ul className="max-w-prose space-y-3 text-ink-2">
          <li>There are two accounts, one for each of you. Nobody else can sign up.</li>
          <li>Every photo and video is checked against your sign-in before it opens. There are no public links.</li>
          <li>Access to Google Drive is stored encrypted and never reaches the browser.</li>
        </ul>
      </Group>
    </div>
  );
}

function Storage({ drive }: { drive: Promise<DriveStatusPayload> }) {
  const { connected, canManageStorage, configured } = use(drive);
  return (
    <div className="max-w-sm">
      <StorageMeter status={drive} />
      {!connected &&
        (!canManageStorage ? (
          <p className="mt-3 text-ink-2">
            It’s set up once, from the other account. You don’t need a Google account of your own.
          </p>
        ) : configured ? (
          <a href="/api/drive/oauth/start" className="btn btn-primary mt-4">
            Connect Google Drive
          </a>
        ) : (
          <p className="mt-3 text-ink-2">Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the server first.</p>
        ))}
    </div>
  );
}

function Group({
  title,
  note,
  id,
  children,
}: {
  title: string;
  note?: string;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="grid scroll-mt-20 gap-x-10 gap-y-5 py-9 md:grid-cols-[13rem_1fr] md:py-11">
      <div>
        <h2 className="t-heading">{title}</h2>
        {note && <p className="mt-1 text-sm text-ink-3">{note}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm text-ink-2">{label}</legend>
      <div className="inline-flex rounded-lg bg-ink/6 p-1">
        {options.map(([option, text]) => (
          <label
            key={option}
            className="cursor-pointer rounded-md px-4 py-1.5 text-ink-2 transition-colors hover:text-ink has-checked:bg-ink has-checked:text-canvas has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-champagne"
          >
            <input
              type="radio"
              name={label}
              className="sr-only"
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
