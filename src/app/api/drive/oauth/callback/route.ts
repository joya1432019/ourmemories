import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { logActivity } from "@/lib/activity";
import { requireApiSession } from "@/lib/auth";
import { safeEqual, verifySignedValue } from "@/lib/crypto";
import {
  createOAuthClient,
  DriveOwnerMismatchError,
  saveOAuthTokensAndProvisionFolders,
} from "@/lib/drive";
import {
  canManageDriveStorage,
  getAppUrl,
  isProductionCookieSecure,
} from "@/lib/env";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OAUTH_STATE_COOKIE = "om_drive_oauth_state";
const MAX_STATE_AGE_MS = 10 * 60 * 1000;

function redirectToSettings(param: string) {
  const res = NextResponse.redirect(`${getAppUrl()}/settings?drive=${encodeURIComponent(param)}`);
  res.cookies.set(OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    secure: isProductionCookieSecure(),
    sameSite: "lax",
    path: "/api/drive/oauth",
    maxAge: 0,
  });
  return res;
}

export async function GET(req: Request) {
  const { session, error } = await requireApiSession(req);
  if (error) return error;

  if (!canManageDriveStorage(session.username)) {
    return redirectToSettings("forbidden");
  }

  const url = new URL(req.url);
  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    logger.warn("drive.oauth_denied", { oauthError, userId: session.userId });
    return redirectToSettings("denied");
  }

  const code = url.searchParams.get("code");
  const returnedState = url.searchParams.get("state");
  if (!code || !returnedState) {
    return redirectToSettings("invalid");
  }

  const cookieStore = await cookies();
  const signedCookie = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  if (!signedCookie) {
    return redirectToSettings("expired");
  }

  const verifiedPayload = verifySignedValue(signedCookie);
  if (!verifiedPayload) {
    return redirectToSettings("invalid_state");
  }

  const [expectedNonce, expectedUserId, issuedAtStr] = verifiedPayload.split(".");
  const issuedAt = Number(issuedAtStr);
  if (
    !expectedNonce ||
    !expectedUserId ||
    !Number.isFinite(issuedAt) ||
    Date.now() - issuedAt > MAX_STATE_AGE_MS ||
    !safeEqual(expectedNonce, returnedState) ||
    !safeEqual(expectedUserId, session.userId)
  ) {
    return redirectToSettings("invalid_state");
  }

  try {
    const oauth2 = createOAuthClient();
    const { tokens } = await oauth2.getToken(code);

    if (!tokens.refresh_token) {
      logger.warn("drive.oauth_missing_refresh_token", { userId: session.userId });
      return redirectToSettings("missing_refresh_token");
    }

    const result = await saveOAuthTokensAndProvisionFolders({
      refreshToken: tokens.refresh_token,
      accessToken: tokens.access_token ?? null,
      expiryDate: tokens.expiry_date ?? null,
      scope: tokens.scope ?? null,
      connectedBy: session.userId,
    });

    await logActivity({
      userId: session.userId,
      action: "drive_connect",
      targetType: "storage",
      targetId: result.folders.rootFolderId,
      summary: `${session.displayName} connected Google Drive storage (${result.accountEmail ?? "dedicated account"})`,
    });

    logger.info("drive.oauth_connected", {
      userId: session.userId,
      rootFolderId: result.folders.rootFolderId,
    });
    return redirectToSettings("connected");
  } catch (err) {
    if (err instanceof DriveOwnerMismatchError) {
      return redirectToSettings("wrong_account");
    }
    logger.error("drive.oauth_callback_error", { error: err });
    return redirectToSettings("error");
  }
}
