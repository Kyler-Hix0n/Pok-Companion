/**
 * Builds the offline catalog snapshot from PokéAPI (https://pokeapi.co).
 *
 *   npm run data:snapshot
 *
 * Raw responses are cached under .cache/pokeapi so re-runs are cheap and polite.
 * Output: data/snapshot/*.json (committed so the app works without network).
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fetchJson, paginate, mapLimit, idFromUrl, type NamedResource } from "../src/lib/http";

const API = "https://pokeapi.co/api/v2";
const ROOT = path.resolve(__dirname, "..");
const CACHE = path.join(ROOT, ".cache", "pokeapi");
const OUT = path.join(ROOT, "data", "snapshot");
fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

let requests = 0;
async function get<T = any>(url: string): Promise<T> {
  const full = url.startsWith("http") ? url : `${API}${url}`;
  const file = path.join(CACHE, crypto.createHash("sha1").update(full).digest("hex") + ".json");
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  requests++;
  const data = await fetchJson<T>(full, { retries: 4, timeoutMs: 30000 });
  fs.writeFileSync(file, JSON.stringify(data));
  return data;
}
const en = (names: { name: string; language: { name: string } }[] | undefined) =>
  names?.find((n) => n.language.name === "en")?.name;
const write = (name: string, data: unknown) => {
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(data));
  console.log(`  wrote ${name} (${(fs.statSync(path.join(OUT, name)).size / 1024).toFixed(0)} KB)`);
};
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

const GEN_NUM: Record<string, number> = {
  "generation-i": 1, "generation-ii": 2, "generation-iii": 3, "generation-iv": 4, "generation-v": 5,
  "generation-vi": 6, "generation-vii": 7, "generation-viii": 8, "generation-ix": 9,
};

async function main() {
  // ---------------------------------------------------------------- species
  log("Paginating /pokemon-species …");
  const sp = await paginate(`${API}/pokemon-species?limit=200`, (u) => get(u));
  log(`  ${sp.results.length} species (provider count ${sp.count}, ${sp.pages} pages)`);
  if (sp.results.length !== sp.count) throw new Error("Species pagination incomplete");

  log("Paginating /pokemon (varieties & forms) …");
  const pk = await paginate(`${API}/pokemon?limit=200`, (u) => get(u));
  log(`  ${pk.results.length} pokemon (provider count ${pk.count})`);
  const pokemonIdBySlug = new Map(pk.results.map((r) => [r.name, idFromUrl(r.url)]));

  log("Fetching 18 types …");
  const typeList = await get<{ results: NamedResource[] }>("/type?limit=100");
  const typesBySlug = new Map<string, { slot: number; type: string }[]>();
  for (const t of typeList.results) {
    if (["unknown", "shadow", "stellar"].includes(t.name)) continue;
    const td = await get<any>(t.url);
    for (const p of td.pokemon) {
      const arr = typesBySlug.get(p.pokemon.name) ?? [];
      arr.push({ slot: p.slot, type: t.name });
      typesBySlug.set(p.pokemon.name, arr);
    }
  }

  log("Fetching species details (names, generation, varieties, evolution) …");
  const speciesDetails = await mapLimit(sp.results, 12, (r) => get<any>(r.url));
  const species = speciesDetails
    .map((d) => ({
      id: d.id as number,
      slug: d.name as string,
      name: en(d.names) ?? d.name,
      gen: GEN_NUM[d.generation.name],
      evolvesFrom: d.evolves_from_species ? idFromUrl(d.evolves_from_species.url) : null,
      chainId: d.evolution_chain ? idFromUrl(d.evolution_chain.url) : null,
      legendary: d.is_legendary || undefined,
      mythical: d.is_mythical || undefined,
      baby: d.is_baby || undefined,
      genderRate: d.gender_rate,
      varieties: d.varieties.map((v: any) => ({
        slug: v.pokemon.name,
        id: pokemonIdBySlug.get(v.pokemon.name) ?? idFromUrl(v.pokemon.url),
        isDefault: v.is_default || undefined,
        types: (typesBySlug.get(v.pokemon.name) ?? []).sort((a, b) => a.slot - b.slot).map((t) => t.type),
      })),
    }))
    .sort((a, b) => a.id - b.id);

  // Cosmetic forms (Vivillon patterns, Flabébé colours …) come from /pokemon-form.
  log("Paginating /pokemon-form …");
  const pf = await paginate(`${API}/pokemon-form?limit=200`, (u) => get(u));
  log(`  ${pf.results.length} forms`);

  // ---------------------------------------------------------------- dexes
  log("Fetching regional Pokédexes …");
  const dexKeys = ["national", "kalos-central", "kalos-coastal", "kalos-mountain", "galar", "isle-of-armor", "crown-tundra"];
  const dexes: Record<string, { id: number; name: string; entries: [number, number][] }> = {};
  for (const k of dexKeys) {
    const d = await get<any>(`/pokedex/${k}`);
    dexes[k] = {
      id: d.id,
      name: en(d.names) ?? k,
      entries: d.pokemon_entries.map((e: any) => [e.entry_number, idFromUrl(e.pokemon_species.url)]),
    };
  }
  const relevantSpecies = new Set<number>();
  for (const k of dexKeys.slice(1)) for (const [, id] of dexes[k].entries) relevantSpecies.add(id);
  for (const s of species) if (s.id <= 721) relevantSpecies.add(s.id);

  // Forms: only fetch details for forms of species that matter to Y/SwSh.
  const speciesSlugs = [...species].sort((a, b) => b.slug.length - a.slug.length);
  const candidateForms = pf.results.filter((f) => {
    const owner = speciesSlugs.find((s) => f.name === s.slug || f.name.startsWith(s.slug + "-"));
    return owner && relevantSpecies.has(owner.id);
  });
  log(`Fetching ${candidateForms.length} form details …`);
  const formDetails = await mapLimit(candidateForms, 12, (f) => get<any>(f.url));
  const forms = formDetails.map((f) => ({
    slug: f.name as string,
    pokemon: f.pokemon.name as string,
    formName: f.form_name as string,
    name: en(f.names) ?? en(f.form_names) ?? f.name,
    isDefault: f.is_default || undefined,
    battleOnly: f.is_battle_only || undefined,
    mega: f.is_mega || undefined,
    versionGroup: f.version_group.name as string,
  }));

  // ---------------------------------------------------------------- evolution chains
  const chainIds = [...new Set(species.map((s) => s.chainId).filter(Boolean))] as number[];
  log(`Fetching ${chainIds.length} evolution chains …`);
  const chainDetails = await mapLimit(chainIds, 12, (id) => get<any>(`/evolution-chain/${id}`));
  const evolutions: { from: number; to: number; details: Record<string, unknown>[] }[] = [];
  const walk = (node: any) => {
    for (const child of node.evolves_to) {
      evolutions.push({
        from: idFromUrl(node.species.url),
        to: idFromUrl(child.species.url),
        details: child.evolution_details.map((d: any) => {
          const o: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(d)) {
            if (v === null || v === false || v === "" || (Array.isArray(v) && !v.length)) continue;
            o[k] = typeof v === "object" && v && "name" in (v as any) ? (v as any).name : v;
          }
          return o;
        }),
      });
      walk(child);
    }
  };
  for (const c of chainDetails) walk(c.chain);

  // ---------------------------------------------------------------- encounters
  const encounters: any[] = [];
  const locations: Record<string, { name: string; region: string; areas: string[] }> = {};
  const methods = new Set<string>();
  const conditions = new Set<string>();
  const VERSIONS: Record<string, { game: string; dlc?: string }> = {
    x: { game: "x" }, y: { game: "y" }, sword: { game: "sword" }, shield: { game: "shield" },
    "the-isle-of-armor-sword": { game: "sword", dlc: "ioa" }, "the-isle-of-armor-shield": { game: "shield", dlc: "ioa" },
    "the-crown-tundra-sword": { game: "sword", dlc: "ct" }, "the-crown-tundra-shield": { game: "shield", dlc: "ct" },
  };
  for (const region of ["kalos", "galar"]) {
    const r = await get<any>(`/region/${region}`);
    log(`Crawling ${r.locations.length} ${region} locations …`);
    const locs = await mapLimit(r.locations as NamedResource[], 10, (l) => get<any>(l.url));
    for (const loc of locs) {
      locations[loc.name] = { name: en(loc.names) ?? loc.name, region, areas: loc.areas.map((a: any) => a.name) };
    }
    const areaRefs = locs.flatMap((l) => l.areas as NamedResource[]);
    const areas = await mapLimit(areaRefs, 10, (a) => get<any>(a.url));
    for (const area of areas) {
      for (const pe of area.pokemon_encounters) {
        for (const vd of pe.version_details) {
          const v = VERSIONS[vd.version.name];
          if (!v) continue;
          // Aggregate per method + condition set.
          const agg = new Map<string, any>();
          for (const ed of vd.encounter_details) {
            const cond = ed.condition_values.map((c: any) => c.name).sort();
            cond.forEach((c: string) => conditions.add(c));
            methods.add(ed.method.name);
            const key = ed.method.name + "|" + cond.join(",");
            const cur = agg.get(key);
            if (cur) {
              cur.min = Math.min(cur.min, ed.min_level);
              cur.max = Math.max(cur.max, ed.max_level);
              cur.chance += ed.chance;
            } else {
              agg.set(key, { method: ed.method.name, cond, min: ed.min_level, max: ed.max_level, chance: ed.chance });
            }
          }
          for (const a of agg.values()) {
            encounters.push({
              p: pe.pokemon.name, g: v.game, ...(v.dlc ? { dlc: v.dlc } : {}),
              area: area.name, loc: area.location.name, m: a.method,
              ...(a.cond.length ? { c: a.cond } : {}), min: a.min, max: a.max, ch: Math.min(100, a.chance),
            });
          }
        }
      }
    }
  }
  log(`  ${encounters.length} raw encounter rows; methods: ${[...methods].join(", ")}`);
  const compacted = compactEncounters(encounters);
  encounters.length = 0;
  encounters.push(...compacted);
  log(`  compacted to ${encounters.length} rows`);

  // ---------------------------------------------------------------- moves / abilities / items
  log("Paginating /move …");
  const mv = await paginate(`${API}/move?limit=200`, (u) => get(u));
  const moveDetails = await mapLimit(mv.results.filter((m) => idFromUrl(m.url) <= 850), 12, (m) => get<any>(m.url));
  const moves = moveDetails
    .filter((m) => GEN_NUM[m.generation.name] <= 8)
    .map((m) => ({
      slug: m.name, name: en(m.names) ?? m.name, type: m.type.name, cls: m.damage_class?.name,
      power: m.power, acc: m.accuracy, pp: m.pp, gen: GEN_NUM[m.generation.name],
    }));
  log(`  ${moves.length} moves`);

  log("Paginating /ability …");
  const ab = await paginate(`${API}/ability?limit=200`, (u) => get(u));
  const abilityDetails = await mapLimit(ab.results.filter((a) => idFromUrl(a.url) < 1000), 12, (a) => get<any>(a.url));
  const abilities = abilityDetails
    .filter((a) => GEN_NUM[a.generation.name] <= 8)
    .map((a) => ({
      slug: a.name, name: en(a.names) ?? a.name, gen: GEN_NUM[a.generation.name],
      short: a.effect_entries?.find((e: any) => e.language.name === "en")?.short_effect
        ?? a.flavor_text_entries?.find((e: any) => e.language.name === "en")?.flavor_text,
    }));
  log(`  ${abilities.length} abilities`);

  log("Fetching holdable items + mega stones …");
  const holdable = await get<any>("/item-attribute/holdable");
  const megaCat = await get<any>("/item-category/mega-stones");
  const itemRefs = new Map<string, string>();
  for (const i of holdable.items) itemRefs.set(i.name, i.url);
  for (const i of megaCat.items) itemRefs.set(i.name, i.url);
  const itemDetails = await mapLimit([...itemRefs.values()], 12, (u) => get<any>(u));
  const items = itemDetails.map((i) => ({
    slug: i.name, name: en(i.names) ?? i.name, category: i.category.name,
    gens: [...new Set(i.game_indices.map((g: any) => GEN_NUM[g.generation.name]))].sort(),
    short: i.effect_entries?.find((e: any) => e.language.name === "en")?.short_effect,
  }));
  log(`  ${items.length} items`);

  const meta = {
    generatedAt: new Date().toISOString(),
    source: API,
    speciesCount: species.length,
    providerSpeciesCount: sp.count,
    pokemonCount: pk.results.length,
    providerPokemonCount: pk.count,
    methods: [...methods].sort(),
    conditions: [...conditions].sort(),
    requests,
  };
  write("meta.json", meta);
  write("species.json", species);
  write("forms.json", forms);
  write("dexes.json", dexes);
  write("evolutions.json", evolutions);
  write("encounters.json", encounters);
  write("locations.json", locations);
  write("moves.json", moves);
  write("abilities.json", abilities);
  write("items.json", items);
  log(`Done. ${requests} network requests.`);
}

/**
 * Merge rows that differ only by weather / berry-tree colour / den star rating, and
 * collapse Max Raid dens to one row per location. Weather and stars become lists.
 */
function compactEncounters(rows: any[]): any[] {
  const isMinor = (c: string) => c.startsWith("weather-") || c.startsWith("berry-tree-type-") || c.startsWith("max-den-");
  const groups = new Map<string, any>();
  for (const r of rows) {
    const cond: string[] = r.c ?? [];
    const major = cond.filter((c) => !isMinor(c));
    const raid = r.m === "max-raid" || r.m === "dynamax-adventure";
    const area = raid ? r.loc : r.area;
    const key = [r.p, r.g, r.dlc ?? "", area, r.m, major.join(",")].join("|");
    let g = groups.get(key);
    if (!g) {
      g = { p: r.p, g: r.g, ...(r.dlc ? { dlc: r.dlc } : {}), area, loc: r.loc, m: r.m, ...(major.length ? { c: major } : {}), min: r.min, max: r.max, ch: r.ch, w: new Set<string>(), s: new Set<string>() };
      groups.set(key, g);
    } else {
      g.min = Math.min(g.min, r.min);
      g.max = Math.max(g.max, r.max);
      g.ch = Math.max(g.ch, r.ch);
    }
    for (const c of cond) {
      if (c.startsWith("weather-")) g.w.add(c.slice(8));
      if (c.startsWith("max-den-rating-")) g.s.add(Number(c.slice(15, 16)));
    }
  }
  return [...groups.values()].map(({ w, s, ...rest }) => ({
    ...rest,
    ...(w.size ? { w: [...w].sort() } : {}),
    ...(s.size ? { s: [...s].sort() } : {}),
  }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
