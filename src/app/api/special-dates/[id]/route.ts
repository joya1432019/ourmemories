import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { specialDates } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { requireApiSession } from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { logger } from "@/lib/logger";
import { isUuid } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const { session, error } = await requireApiSession(req);
  if (error) return error;

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Invalid milestone ID." }, { status: 400 });
  }

  try {
    const db = getDb();
    const [deleted] = await db
      .delete(specialDates)
      .where(eq(specialDates.id, id))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Milestone not found." }, { status: 404 });
    }

    await logActivity({
      userId: session.userId,
      action: "special_date_delete",
      targetType: "timeline",
      targetId: id,
      summary: `${session.displayName} removed milestone "${deleted.title}"`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("special_dates.delete_error", { error: err });
    return NextResponse.json(
      { error: "Unable to delete milestone." },
      { status: 500 }
    );
  }
}
