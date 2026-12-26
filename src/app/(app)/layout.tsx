import { requirePageSession } from "@/lib/auth";
import { getUploadLimits } from "@/lib/env";
import { getPrefs } from "@/lib/prefs-server";
import { AppShell } from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, { timeZone }] = await Promise.all([requirePageSession(), getPrefs()]);
  const { maxImageBytes, maxVideoBytes } = getUploadLimits();
  return (
    <AppShell
      user={{
        id: session.userId,
        username: session.username,
        displayName: session.displayName,
      }}
      timeZone={timeZone}
      uploadLimits={{ maxImageBytes, maxVideoBytes }}
    >
      {children}
    </AppShell>
  );
}
