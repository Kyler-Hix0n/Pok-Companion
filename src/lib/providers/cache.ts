import { db } from "../db";
import { fetchJson, ProviderError, type FetchLike } from "../http";

export interface Cached<T> {
  data: T;
  stale: boolean; // served from cache because the provider failed
  fetchedAt: number;
  error?: string;
}

const DAY = 86400_000;
const g = globalThis as unknown as { __providerFetch?: FetchLike };

/** Tests can inject a fake fetch to simulate outages. */
export function setProviderFetch(f: FetchLike | undefined) {
  g.__providerFetch = f;
}

/**
 * Fetch JSON through the SQLite provider cache.
 * Fresh cache -> returned directly. Expired/missing -> fetch; on failure fall back
 * to stale cache (stale: true). No cache and provider down -> ProviderError.
 */
export async function cachedJson<T>(
  url: string,
  opts: { ttlMs?: number; transform?: (raw: any) => T; provider?: string } = {},
): Promise<Cached<T>> {
  const { ttlMs = 7 * DAY, transform = (x: any) => x as T, provider } = opts;
  const row = db().prepare("SELECT body, fetched_at FROM provider_cache WHERE url = ?").get(url) as
    | { body: string; fetched_at: number }
    | undefined;
  if (row && Date.now() - row.fetched_at < ttlMs) {
    return { data: JSON.parse(row.body) as T, stale: false, fetchedAt: row.fetched_at };
  }
  try {
    const raw = await fetchJson(url, { fetchImpl: g.__providerFetch, timeoutMs: 10000, retries: 1, provider });
    const data = transform(raw);
    const now = Date.now();
    db()
      .prepare("INSERT INTO provider_cache (url, body, fetched_at) VALUES (?, ?, ?) ON CONFLICT(url) DO UPDATE SET body=excluded.body, fetched_at=excluded.fetched_at")
      .run(url, JSON.stringify(data), now);
    return { data, stale: false, fetchedAt: now };
  } catch (err) {
    if (row) return { data: JSON.parse(row.body) as T, stale: true, fetchedAt: row.fetched_at, error: (err as Error).message };
    if (err instanceof ProviderError) throw err;
    throw new ProviderError((err as Error).message, provider ?? new URL(url).host);
  }
}
