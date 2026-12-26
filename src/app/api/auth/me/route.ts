import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { requireApiSession } from "@/lib/auth";
import { verifyCsrf } from "@/lib/csrf";
import { logger } from "@/lib/logger";
import { profileSchema } from "@/lib/validation";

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

export async function PATCH(req: Request) {
  const csrfError = verifyCsrf(req);
  if (csrfError) return csrfError;

  const { session, error } = await requireApiSession(req);
  if (error) return error;

  const parsed = profileSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid profile." },
      { status: 400 }
    );
  }

  try {
    await getDb()
      .update(users)
      .set({ displayName: parsed.data.displayName, updatedAt: new Date() })
      .where(eq(users.id, session.userId));
    return NextResponse.json({ displayName: parsed.data.displayName });
  } catch (err) {
    logger.error("auth.profile_update_error", { error: err });
    return NextResponse.json({ error: "Unable to save your name." }, { status: 500 });
  }
}
