import { cachedJson, type Cached } from "./cache";
import { ProviderError } from "../http";

export const POKEAPI = process.env.POKEAPI_BASE ?? "https://pokeapi.co/api/v2";

export interface PokemonDetail {
  id: number; slug: string; height: number; weight: number; types: string[];
  stats: Record<string, number>;
  abilities: { slug: string; hidden: boolean }[];
  artwork: string | null; artworkShiny: string | null; sprite: string | null;
  // moves keyed by version group (only the ones this app uses)
  learnsets: Record<string, { move: string; method: string; level: number }[]>;
}

export interface SpeciesDetail {
  id: number; genus: string | null; eggGroups: string[]; habitat: string | null; color: string | null;
  captureRate: number; baseHappiness: number | null; growthRate: string | null;
  flavor: { version: string; text: string }[];
}

const STAT_KEY: Record<string, string> = {
  hp: "hp", attack: "atk", defense: "def", "special-attack": "spa", "special-defense": "spd", speed: "spe",
};
const KEEP_VG = new Set(["x-y", "sword-shield", "omega-ruby-alpha-sapphire", "the-isle-of-armor", "the-crown-tundra"]);

export function trimPokemon(raw: any): PokemonDetail {
  const learnsets: PokemonDetail["learnsets"] = {};
  for (const m of raw.moves ?? []) {
    for (const d of m.version_group_details) {
      const vg = d.version_group.name;
      if (!KEEP_VG.has(vg)) continue;
      (learnsets[vg] ??= []).push({ move: m.move.name, method: d.move_learn_method.name, level: d.level_learned_at });
    }
  }
  const art = raw.sprites?.other?.["official-artwork"];
  return {
    id: raw.id, slug: raw.name, height: raw.height, weight: raw.weight,
    types: [...raw.types].sort((a: any, b: any) => a.slot - b.slot).map((t: any) => t.type.name),
    stats: Object.fromEntries(raw.stats.map((s: any) => [STAT_KEY[s.stat.name] ?? s.stat.name, s.base_stat])),
    abilities: raw.abilities.map((a: any) => ({ slug: a.ability.name, hidden: a.is_hidden })),
    artwork: art?.front_default ?? raw.sprites?.front_default ?? null,
    artworkShiny: art?.front_shiny ?? null,
    sprite: raw.sprites?.front_default ?? null,
    learnsets,
  };
}

export function trimSpecies(raw: any): SpeciesDetail {
  const flavor: SpeciesDetail["flavor"] = [];
  const seen = new Set<string>();
  for (const f of raw.flavor_text_entries ?? []) {
    if (f.language.name !== "en") continue;
    const text = String(f.flavor_text).replace(/[\f\n\r­]+/g, " ").replace(/\s+/g, " ").trim();
    const key = f.version.name;
    if (seen.has(key)) continue;
    seen.add(key);
    flavor.push({ version: key, text });
  }
  return {
    id: raw.id,
    genus: raw.genera?.find((g: any) => g.language.name === "en")?.genus ?? null,
    eggGroups: (raw.egg_groups ?? []).map((e: any) => e.name),
    habitat: raw.habitat?.name ?? null,
    color: raw.color?.name ?? null,
    captureRate: raw.capture_rate,
    baseHappiness: raw.base_happiness,
    growthRate: raw.growth_rate?.name ?? null,
    flavor,
  };
}

export async function getPokemonDetail(slug: string): Promise<Cached<PokemonDetail>> {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new ProviderError("Invalid slug", "pokeapi", 400);
  return cachedJson(`${POKEAPI}/pokemon/${slug}`, { transform: trimPokemon, provider: "PokéAPI", ttlMs: 30 * 86400_000 });
}

export async function getSpeciesDetail(id: number): Promise<Cached<SpeciesDetail>> {
  return cachedJson(`${POKEAPI}/pokemon-species/${id}`, { transform: trimSpecies, provider: "PokéAPI", ttlMs: 30 * 86400_000 });
}

/** Safe wrapper for pages: never throws, reports the failure instead. */
export async function tryProvider<T>(p: Promise<Cached<T>>): Promise<Cached<T> | { error: string }> {
  try {
    return await p;
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export const VERSION_LABEL: Record<string, string> = {
  red: "Red", blue: "Blue", yellow: "Yellow", gold: "Gold", silver: "Silver", crystal: "Crystal", ruby: "Ruby",
  sapphire: "Sapphire", emerald: "Emerald", firered: "FireRed", leafgreen: "LeafGreen", diamond: "Diamond", pearl: "Pearl",
  platinum: "Platinum", heartgold: "HeartGold", soulsilver: "SoulSilver", black: "Black", white: "White",
  "black-2": "Black 2", "white-2": "White 2", x: "X", y: "Y", "omega-ruby": "Omega Ruby", "alpha-sapphire": "Alpha Sapphire",
  sun: "Sun", moon: "Moon", "ultra-sun": "Ultra Sun", "ultra-moon": "Ultra Moon", "lets-go-pikachu": "Let's Go, Pikachu!",
  "lets-go-eevee": "Let's Go, Eevee!", sword: "Sword", shield: "Shield", "legends-arceus": "Legends: Arceus",
  "brilliant-diamond": "Brilliant Diamond", "shining-pearl": "Shining Pearl", scarlet: "Scarlet", violet: "Violet",
};
