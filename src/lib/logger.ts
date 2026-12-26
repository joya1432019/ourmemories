const REDACTED_KEYS = new Set([
  "password",
  "passwordhash",
  "password_hash",
  "currentpassword",
  "newpassword",
  "token",
  "accesstoken",
  "access_token",
  "refreshtoken",
  "refresh_token",
  "encryptedrefreshtoken",
  "encryptedaccesstoken",
  "encryptedresumableuri",
  "resumableuri",
  "secret",
  "clientsecret",
  "client_secret",
  "sessionsecret",
  "tokenencryptionkey",
  "authorization",
  "cookie",
  "set-cookie",
  "state",
  "code",
]);

function sanitizeMeta(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...(process.env.NODE_ENV !== "production" && value.stack
        ? { stack: value.stack }
        : {}),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeMeta(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(k.toLowerCase())) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeMeta(v, depth + 1);
      }
    }
    return out;
  }
  if (typeof value === "string" && value.length > 500) {
    return value.slice(0, 500) + "...[truncated]";
  }
  return value;
}

type LogLevel = "info" | "warn" | "error";

function write(level: LogLevel, event: string, meta?: Record<string, unknown>) {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ? { meta: sanitizeMeta(meta) } : {}),
  };
  const line = JSON.stringify(payload);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  info: (event: string, meta?: Record<string, unknown>) =>
    write("info", event, meta),
  warn: (event: string, meta?: Record<string, unknown>) =>
    write("warn", event, meta),
  error: (event: string, meta?: Record<string, unknown>) =>
    write("error", event, meta),
};
