import { requirePageSession } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requirePageSession();
  return (
    <AppShell
      user={{
        id: session.userId,
        username: session.username,
        displayName: session.displayName,
        createdAt: session.createdAt.toISOString(),
      }}
    >
      {children}
    </AppShell>
  );
}
