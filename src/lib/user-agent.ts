/** "Safari on iPhone" for the session list. Display only, never used for access decisions. */
export function describeUserAgent(userAgent: string | null): string {
  const ua = userAgent ?? "";
  const match = (pairs: [RegExp, string][]) => pairs.find(([pattern]) => pattern.test(ua))?.[1];
  const browser = match([
    [/Edg\//, "Edge"],
    [/OPR\//, "Opera"],
    [/Firefox\/|FxiOS\//, "Firefox"],
    [/Chrome\/|CriOS\//, "Chrome"],
    [/Safari\//, "Safari"],
  ]);
  const device = match([
    [/iPhone/, "iPhone"],
    [/iPad/, "iPad"],
    [/Android/, "Android"],
    [/Mac OS X/, "Mac"],
    [/Windows/, "Windows"],
    [/Linux/, "Linux"],
  ]);
  if (browser && device) return `${browser} on ${device}`;
  return browser ?? device ?? "Unknown device";
}
