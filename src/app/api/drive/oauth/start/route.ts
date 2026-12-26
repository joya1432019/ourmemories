import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { generateOpaqueToken, signValue } from "@/lib/crypto";
import { buildGoogleOAuthUrl } from "@/lib/drive";
import {
  canManageDriveStorage,
  getGoogleOAuthConfig,
  isProductionCookieSecure,
} from "@/lib/env";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const OAUTH_STATE_COOKIE = "om_drive_oauth_state";

export async function GET(req: Request) {
  const { session, error } = await requireApiSession(req);
  if (error) return error;

  // Only the designated vault owner account may initiate OAuth for the shared Drive
  if (!canManageDriveStorage(session.username)) {
    return NextResponse.json(
      { error: "Only the vault owner can authorize the shared Google Drive account." },
      { status: 403 }
    );
  }

  const { isConfigured } = getGoogleOAuthConfig();
  if (!isConfigured) {
    return NextResponse.json(
      {
        error:
          "Google OAuth credentials are not configured on the server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.",
      },
      { status: 503 }
    );
  }

  try {
    const nonce = generateOpaqueToken(24);
    const payload = `${nonce}.${session.userId}.${Date.now()}`;
    const signedState = signValue(payload);
    const authUrl = buildGoogleOAuthUrl(nonce);

    const res = NextResponse.redirect(authUrl);
    res.cookies.set(OAUTH_STATE_COOKIE, signedState, {
      httpOnly: true,
      secure: isProductionCookieSecure(),
      sameSite: "lax",
      path: "/api/drive/oauth",
      maxAge: 600, // 10 minutes
    });
    return res;
  } catch (err) {
    logger.error("drive.oauth_start_error", { error: err });
    return NextResponse.json(
      { error: "Unable to initiate Google Drive authorization." },
      { status: 500 }
    );
  }
}
