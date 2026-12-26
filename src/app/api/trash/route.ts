import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { listTrashedMedia } from "@/lib/media-queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { error } = await requireApiSession(req);
  if (error) return error;

  try {
    const items = await listTrashedMedia();
    return NextResponse.json({ items });
  } catch (err) {
    logger.error("trash.list_error", { error: err });
    return NextResponse.json(
      { error: "Unable to load Trash items." },
      { status: 500 }
    );
  }
}
