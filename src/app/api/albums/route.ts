import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { albums } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { requireApiSession } from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { logger } from "@/lib/logger";
import { listAlbumsWithStats } from "@/lib/media-queries";
import { albumCreateSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { error } = await requireApiSession(req);
  if (error) return error;

  try {
    const items = await listAlbumsWithStats();
    return NextResponse.json({ items });
  } catch (err) {
    logger.error("albums.list_error", { error: err });
    return NextResponse.json({ error: "Unable to load albums." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const { session, error } = await requireApiSession(req);
  if (error) return error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = albumCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid album payload." },
      { status: 400 }
    );
  }

  try {
    const db = getDb();
    const [created] = await db
      .insert(albums)
      .values({
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        coverMediaId: parsed.data.coverMediaId ?? null,
        createdBy: session.userId,
      })
      .returning();

    if (created) {
      await logActivity({
        userId: session.userId,
        action: "album_create",
        targetType: "album",
        targetId: created.id,
        summary: `${session.displayName} created album "${created.name}"`,
      });
    }

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    logger.error("albums.create_error", { error: err });
    return NextResponse.json(
      { error: "Unable to create album." },
      { status: 500 }
    );
  }
}
