"use client";

import Link from "next/link";
import { use } from "react";
import type { DriveStatusPayload } from "@/types/api";
import { formatBytes } from "@/lib/format";

/** Appears only when Google Drive needs attention. Suspends until the status arrives. */
export function DriveNotice({ status }: { status: Promise<DriveStatusPayload> }) {
  const drive = use(status);
  if (drive.connected) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-lg bg-wine px-5 py-4 text-on-wine">
      <p className="min-w-60 flex-1">
        {drive.canManageStorage
          ? "Google Drive isn’t connected, so photos can’t be added or opened yet."
          : "Our storage isn’t connected yet. It only has to be set up once, from the other account. You don’t need a Google account of your own."}
      </p>
      {drive.canManageStorage && (
        <Link href="/settings#storage" className="btn bg-on-wine text-wine">
          Connect in Settings
        </Link>
      )}
    </div>
  );
}

export function StorageMeter({ status }: { status: Promise<DriveStatusPayload> }) {
  const { quota, connected, error } = use(status);
  if (!connected) return <p className="text-ink-2">{error ?? "Google Drive isn’t connected."}</p>;
  if (!quota) return <p className="text-ink-2">Google didn’t report how much space is left.</p>;
  const used = quota.usage ?? 0;
  return (
    <div>
      <p>
        {formatBytes(used)}
        <span className="text-ink-2">
          {quota.limit ? ` of ${formatBytes(quota.limit)} used in Google Drive` : " used in Google Drive"}
        </span>
      </p>
      {quota.limit && (
        <div className="mt-2.5 h-[3px] overflow-hidden rounded-full bg-ink/12" aria-hidden="true">
          <div
            className="h-full rounded-full bg-champagne"
            style={{ width: `${Math.min(100, Math.max(0.5, (used / quota.limit) * 100))}%` }}
          />
        </div>
      )}
    </div>
  );
}
