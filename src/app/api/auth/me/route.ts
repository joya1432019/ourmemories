import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { session, error } = await requireApiSession(req);
  if (error) return error;

  return NextResponse.json({
    user: {
      id: session.userId,
      username: session.username,
      displayName: session.displayName,
      createdAt: session.createdAt.toISOString(),
    },
    session: {
      expiresAt: session.expiresAt.toISOString(),
      rememberMe: session.rememberMe,
    },
  });
}
