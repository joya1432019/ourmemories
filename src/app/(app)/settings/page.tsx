import { listUserSessions, requirePageSession } from "@/lib/auth";
import { getDriveConnectionStatus } from "@/lib/drive";
import { canManageDriveStorage } from "@/lib/env";
import { getPrefs } from "@/lib/prefs-server";
import { SettingsClient } from "@/components/SettingsClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ drive?: string | string[] }>;
}) {
  const session = await requirePageSession();
  const [sessions, prefs, params] = await Promise.all([
    listUserSessions(session.userId, session.sessionId),
    getPrefs(),
    searchParams,
  ]);

  return (
    <SettingsClient
      user={{
        id: session.userId,
        username: session.username,
        displayName: session.displayName,
        createdAt: session.createdAt.toISOString(),
      }}
      prefs={prefs}
      sessions={sessions}
      sessionExpiresAt={session.expiresAt.toISOString()}
      drive={getDriveConnectionStatus(canManageDriveStorage(session.username))}
      driveFlag={typeof params.drive === "string" ? params.drive : null}
    />
  );
}
