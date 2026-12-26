"use client";

/** fetch() for our own API: JSON in, JSON out, a readable Error on failure. */
export async function api<T = unknown>(
  url: string,
  options: { method?: string; json?: unknown; signal?: AbortSignal } = {}
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: options.method,
      signal: options.signal,
      ...(options.json !== undefined && {
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(options.json),
      }),
    });
  } catch (err) {
    if (options.signal?.aborted) throw err;
    throw new Error("You appear to be offline. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (res.status === 401 && data.error === "Authentication required.") {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load drops every cached private page
    window.location.assign("/login");
  }
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong. Please try again.";
}
