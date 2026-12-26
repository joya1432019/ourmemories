import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { LandingHero } from "@/components/LandingHero";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  const session = await getCurrentSession();
  if (session) {
    redirect("/dashboard");
  }
  return <LandingHero />;
}
