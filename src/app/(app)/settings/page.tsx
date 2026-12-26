import { requirePageSession } from "@/lib/auth";
import { getDriveConnectionStatus } from "@/lib/drive";
import { canManageDriveStorage } from "@/lib/env";
import { SettingsClient } from "@/components/SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ drive?: string }>;
}) {
  const session = await requirePageSession();
  const [driveStatus, resolvedParams] = await Promise.all([
    getDriveConnectionStatus(canManageDriveStorage(session.username)),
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
      sessionExpiresAt={session.expiresAt.toISOString()}
      initialDriveStatus={driveStatus}
      driveCallbackFlag={resolvedParams.drive ?? null}
    />
  );
}
