import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { getDriveConnectionStatus } from "@/lib/drive";
import { canManageDriveStorage } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { session, error } = await requireApiSession(req);
  if (error) return error;

  const status = await getDriveConnectionStatus(
    canManageDriveStorage(session.username)
  );
  return NextResponse.json(status);
}
