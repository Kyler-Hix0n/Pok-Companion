import { resetDb } from "@/lib/db";
import { setProviderFetch } from "@/lib/providers/cache";
import { catalog, defaultVariety } from "@/lib/catalog";

export function freshDb() {
  return resetDb();
}

const jsonResponse = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

/** Build a PokéAPI /pokemon payload with an X/Y + SwSh learnset. */
export function fakePokemon(slug: string, opts: { abilities?: [string, boolean][]; moves?: string[] } = {}) {
  const s = catalog().speciesByPokemon.get(slug)!;
  const v = s.varieties.find((x) => x.slug === slug) ?? defaultVariety(s);
  const vgd = (vg: string) => ({ version_group: { name: vg }, move_learn_method: { name: "level-up" }, level_learned_at: 30 });
  return {
    id: v.id, name: slug, height: 10, weight: 100,
    types: v.types.map((t, i) => ({ slot: i + 1, type: { name: t } })),
    stats: ["hp", "attack", "defense", "special-attack", "special-defense", "speed"].map((n) => ({ stat: { name: n }, base_stat: 80 })),
    abilities: (opts.abilities ?? [["blaze", false], ["solar-power", true]]).map(([a, h]) => ({ ability: { name: a }, is_hidden: h })),
    moves: (opts.moves ?? []).map((m) => ({ move: { name: m }, version_group_details: [vgd("x-y"), vgd("sword-shield")] })),
    sprites: { front_default: null, other: { "official-artwork": { front_default: `https://example.test/${v.id}.png` } } },
  };
}

/** Install a fake provider fetch. `routes` maps URL substrings to payloads (or a status number). */
export function mockProviders(routes: Record<string, unknown>) {
  const calls: string[] = [];
  setProviderFetch(async (url: string) => {
    calls.push(url);
    for (const [k, v] of Object.entries(routes)) {
      if (url.includes(k)) return typeof v === "number" ? jsonResponse({ error: "x" }, v) : jsonResponse(v);
    }
    return jsonResponse({ detail: "Not found" }, 404);
  });
  return calls;
}

export function providersDown() {
  setProviderFetch(async () => {
    throw new TypeError("fetch failed (simulated outage)");
  });
}

export function clearProviders() {
  setProviderFetch(undefined);
}
