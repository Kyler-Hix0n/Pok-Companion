// Shared HTTP helpers for provider clients (PokéAPI, TCGdex, Wikipedia).
// Kept dependency-free so they work in Next route handlers, scripts and tests.

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export class ProviderError extends Error {
  constructor(
    message: string,
    public readonly provider: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export interface FetchJsonOptions {
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  retries?: number;
  provider?: string;
  headers?: Record<string, string>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchJson<T = unknown>(url: string, opts: FetchJsonOptions = {}): Promise<T> {
  const { fetchImpl = fetch, timeoutMs = 15000, retries = 2, provider = new URL(url).host } = opts;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        signal: ctrl.signal,
        headers: { accept: "application/json", "user-agent": "LivePokedex/1.0 (personal companion app)", ...opts.headers },
      });
      if (res.status === 404) throw new ProviderError(`Not found: ${url}`, provider, 404);
      if (!res.ok) throw new ProviderError(`HTTP ${res.status} for ${url}`, provider, res.status);
      return (await res.json()) as T;
    } catch (err) {
      lastErr = err;
      if (err instanceof ProviderError && err.status === 404) throw err;
      if (attempt < retries) await sleep(300 * 2 ** attempt);
    } finally {
      clearTimeout(timer);
    }
  }
  if (lastErr instanceof ProviderError) throw lastErr;
  throw new ProviderError(`Request failed for ${url}: ${(lastErr as Error)?.message ?? lastErr}`, provider);
}

export interface NamedResource {
  name: string;
  url: string;
}

interface Page {
  count: number;
  next: string | null;
  results: NamedResource[];
}

/**
 * Follows PokéAPI-style `next` links until exhausted. Returns all results and
 * the provider-reported `count` so callers can verify completeness.
 */
export async function paginate(
  firstUrl: string,
  getPage: (url: string) => Promise<Page>,
  maxPages = 500,
): Promise<{ results: NamedResource[]; count: number; pages: number }> {
  const results: NamedResource[] = [];
  let url: string | null = firstUrl;
  let count = 0;
  let pages = 0;
  while (url && pages < maxPages) {
    const page: Page = await getPage(url);
    count = page.count;
    results.push(...page.results);
    url = page.next;
    pages++;
  }
  return { results, count, pages };
}

/** Run async tasks with bounded concurrency, preserving input order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

export const idFromUrl = (url: string): number => Number(url.replace(/\/$/, "").split("/").pop());
