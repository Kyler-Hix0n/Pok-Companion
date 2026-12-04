import { cachedJson } from "./cache";
import type { Species } from "../catalog";

export interface WikiSummary { title: string; extract: string; url: string }

/**
 * Optional background summary. Only accepted when the article clearly matches the
 * Pokémon: a standard (non-disambiguation) page whose title equals the species
 * name and whose description or extract identifies it as a Pokémon. Redirects to
 * list articles change the title and are rejected. Returns null otherwise.
 */
export async function wikiSummary(s: Species): Promise<WikiSummary | null> {
  if (process.env.DISABLE_WIKIPEDIA === "1") return null;
  const candidates = [`${s.name} (Pokémon)`, s.name];
  for (const title of candidates) {
    try {
      const r = await cachedJson<any>(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`, {
        provider: "Wikipedia",
        ttlMs: 30 * 86400_000,
      });
      const accepted = acceptWiki(r.data, s.name);
      if (accepted) return accepted;
    } catch {
      // 404 or outage: try the next candidate, then give up silently.
    }
  }
  return null;
}

export function acceptWiki(d: any, speciesName: string): WikiSummary | null {
  if (!d || d.type !== "standard") return null;
  const title = String(d.title ?? "");
  const norm = (t: string) => t.replace(/\s*\(Pokémon\)$/i, "").toLowerCase();
  if (norm(title) !== speciesName.toLowerCase()) return null;
  const desc = `${d.description ?? ""} ${String(d.extract ?? "").slice(0, 300)}`;
  if (!/Pokémon/i.test(desc)) return null;
  return { title, extract: String(d.extract), url: d.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}` };
}
