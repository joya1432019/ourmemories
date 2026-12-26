import { NextResponse } from "next/server";
import { getAppUrl } from "./env";

function extractOrigin(urlStr: string): string | null {
  try {
    return new URL(urlStr).origin;
  } catch {
    return null;
  }
}

export function isSameOriginRequest(req: Request): boolean {
  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite === "cross-site") {
    return false;
  }

  const allowedOrigins = new Set<string>();
  const appOrigin = extractOrigin(getAppUrl());
  if (appOrigin) allowedOrigins.add(appOrigin);

  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const proto =
    req.headers.get("x-forwarded-proto") ||
    (req.url.startsWith("https://") ? "https" : "http");
  if (host) {
    const reqHostOrigin = extractOrigin(`${proto}://${host}`);
    if (reqHostOrigin) allowedOrigins.add(reqHostOrigin);
  }

  const originHeader = req.headers.get("origin");
  if (originHeader) {
    const parsedOrigin = extractOrigin(originHeader);
    return Boolean(parsedOrigin && allowedOrigins.has(parsedOrigin));
  }

  const refererHeader = req.headers.get("referer");
  if (refererHeader) {
    const parsedReferer = extractOrigin(refererHeader);
    return Boolean(parsedReferer && allowedOrigins.has(parsedReferer));
  }

  // Reject browser state-changing requests lacking Origin & Referer in production
  // unless non-browser client explicitly passes matching Host.
  if (secFetchSite) {
    return secFetchSite === "same-origin" || secFetchSite === "none";
  }

  return process.env.NODE_ENV !== "production";
}

export function verifyCsrf(req: Request): NextResponse | null {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }
  if (!isSameOriginRequest(req)) {
    return NextResponse.json(
      { error: "Cross-origin request rejected." },
      { status: 403 }
    );
  }
  return null;
}
