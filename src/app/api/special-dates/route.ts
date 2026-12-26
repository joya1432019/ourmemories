import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { specialDates } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { requireApiSession } from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { logger } from "@/lib/logger";
import { listSpecialDates } from "@/lib/media-queries";
import { specialDateSchema } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { error } = await requireApiSession(req);
  if (error) return error;

  try {
    const items = await listSpecialDates();
    return NextResponse.json({ items });
  } catch (err) {
    logger.error("special_dates.list_error", { error: err });
    return NextResponse.json(
      { error: "Unable to load special dates." },
      { status: 500 }
    );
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

  const parsed = specialDateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid special date." },
      { status: 400 }
    );
  }

  try {
    const db = getDb();
    const [created] = await db
      .insert(specialDates)
      .values({
        title: parsed.data.title,
        date: parsed.data.date,
        note: parsed.data.note ?? null,
        createdBy: session.userId,
      })
      .returning();

    if (created) {
      await logActivity({
        userId: session.userId,
        action: "special_date_add",
        targetType: "timeline",
        targetId: created.id,
        summary: `${session.displayName} added milestone "${created.title}"`,
      });
    }

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (err) {
    logger.error("special_dates.create_error", { error: err });
    return NextResponse.json(
      { error: "Unable to create special date." },
      { status: 500 }
    );
  }
}
