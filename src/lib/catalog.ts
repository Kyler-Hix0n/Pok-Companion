import fs from "node:fs";
import path from "node:path";
import { GAMES, LAST_VG_FOR_GAME, VERSION_GROUP_ORDER, type GameKey, type DexDef } from "./games";

// Offline catalog built by scripts/build-snapshot.ts from PokéAPI.

export interface Variety { slug: string; id: number; isDefault?: boolean; types: string[] }
export interface Species {
  id: number; slug: string; name: string; gen: number; evolvesFrom: number | null; chainId: number | null;
  legendary?: boolean; mythical?: boolean; baby?: boolean; genderRate: number; varieties: Variety[];
}
export interface FormRow {
  slug: string; pokemon: string; formName: string; name: string; isDefault?: boolean; battleOnly?: boolean;
  mega?: boolean; versionGroup: string;
}
export interface Encounter {
  p: string; g: "x" | "y" | "sword" | "shield"; dlc?: "ioa" | "ct"; area: string; loc: string; m: string;
  c?: string[]; min: number; max: number; ch: number; w?: string[]; s?: number[];
}
export interface EvolutionEdge { from: number; to: number; details: Record<string, unknown>[] }
export interface MoveRow { slug: string; name: string; type: string; cls?: string; power: number | null; acc: number | null; pp: number | null; gen: number }
export interface AbilityRow { slug: string; name: string; gen: number; short?: string }
export interface ItemRow { slug: string; name: string; category: string; gens: number[]; short?: string }
export interface LocationRow { name: string; region: string; areas: string[] }
export interface SnapshotMeta {
  generatedAt: string; source: string; speciesCount: number; providerSpeciesCount: number;
  pokemonCount: number; providerPokemonCount: number;
}

interface Catalog {
  meta: SnapshotMeta;
  species: Species[];
  speciesById: Map<number, Species>;
  speciesBySlug: Map<string, Species>;
  speciesByPokemon: Map<string, Species>;
  varietyBySlug: Map<string, Variety>;
  forms: FormRow[];
  formsBySpecies: Map<number, FormRow[]>;
  dexes: Record<string, { id: number; name: string; entries: [number, number][] }>;
  evolutions: EvolutionEdge[];
  evoFrom: Map<number, EvolutionEdge[]>; // keyed by target species
  evoTo: Map<number, EvolutionEdge[]>; // keyed by source species
  encounters: Encounter[];
  encountersBySpecies: Map<number, Encounter[]>;
  locations: Record<string, LocationRow>;
  moves: Map<string, MoveRow>;
  abilities: Map<string, AbilityRow>;
  items: Map<string, ItemRow>;
}

const g = globalThis as unknown as { __catalog?: Catalog };

export function snapshotDir() {
  return process.env.SNAPSHOT_DIR ?? path.join(process.cwd(), "data", "snapshot");
}

function load<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(snapshotDir(), name), "utf8")) as T;
}

export function catalog(): Catalog {
  if (g.__catalog) return g.__catalog;
  const species = load<Species[]>("species.json");
  const speciesById = new Map(species.map((s) => [s.id, s]));
  const speciesBySlug = new Map(species.map((s) => [s.slug, s]));
  const speciesByPokemon = new Map<string, Species>();
  const varietyBySlug = new Map<string, Variety>();
  for (const s of species) for (const v of s.varieties) { speciesByPokemon.set(v.slug, s); varietyBySlug.set(v.slug, v); }

  const forms = load<FormRow[]>("forms.json");
  const formsBySpecies = new Map<number, FormRow[]>();
  for (const f of forms) {
    const s = speciesByPokemon.get(f.pokemon);
    if (!s) continue;
    const arr = formsBySpecies.get(s.id) ?? [];
    arr.push(f);
    formsBySpecies.set(s.id, arr);
  }

  const evolutions = load<EvolutionEdge[]>("evolutions.json");
  const evoFrom = new Map<number, EvolutionEdge[]>();
  const evoTo = new Map<number, EvolutionEdge[]>();
  for (const e of evolutions) {
    evoFrom.set(e.to, [...(evoFrom.get(e.to) ?? []), e]);
    evoTo.set(e.from, [...(evoTo.get(e.from) ?? []), e]);
  }

  const encounters = load<Encounter[]>("encounters.json");
  const encountersBySpecies = new Map<number, Encounter[]>();
  for (const e of encounters) {
    const s = speciesByPokemon.get(e.p);
    if (!s) continue;
    const arr = encountersBySpecies.get(s.id) ?? [];
    arr.push(e);
    encountersBySpecies.set(s.id, arr);
  }

  g.__catalog = {
    meta: load<SnapshotMeta>("meta.json"),
    species, speciesById, speciesBySlug, speciesByPokemon, varietyBySlug,
    forms, formsBySpecies,
    dexes: load("dexes.json"),
    evolutions, evoFrom, evoTo,
    encounters, encountersBySpecies,
    locations: load("locations.json"),
    moves: new Map(load<MoveRow[]>("moves.json").map((m) => [m.slug, m])),
    abilities: new Map(load<AbilityRow[]>("abilities.json").map((a) => [a.slug, a])),
    items: new Map(load<ItemRow[]>("items.json").map((i) => [i.slug, i])),
  };
  return g.__catalog;
}

export const getSpecies = (idOrSlug: number | string): Species | undefined => {
  const c = catalog();
  if (typeof idOrSlug === "number") return c.speciesById.get(idOrSlug);
  if (/^\d+$/.test(idOrSlug)) return c.speciesById.get(Number(idOrSlug));
  return c.speciesBySlug.get(idOrSlug) ?? c.speciesByPokemon.get(idOrSlug);
};

export const defaultVariety = (s: Species): Variety => s.varieties.find((v) => v.isDefault) ?? s.varieties[0];

export const artworkUrl = (pokemonId: number, shiny = false) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${shiny ? "shiny/" : ""}${pokemonId}.png`;
export const spriteUrl = (pokemonId: number) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${pokemonId}.png`;

export function locationName(slug: string): string {
  const l = catalog().locations[slug];
  if (l?.name && l.name !== slug) return l.name;
  return titleCase(slug.replace(/^(kalos|galar)-/, ""));
}

import { titleCase } from "./format";
export { titleCase };

/** Display name for a variety slug, e.g. "meowth-galar" -> "Meowth (Galar)". */
export function varietyLabel(slug: string): string {
  const s = catalog().speciesByPokemon.get(slug);
  if (!s) return titleCase(slug);
  if (slug === s.slug || defaultVariety(s).slug === slug) return s.name;
  const suffix = slug.startsWith(s.slug + "-") ? slug.slice(s.slug.length + 1) : slug;
  return `${s.name} (${titleCase(suffix)})`;
}

// ------------------------------------------------------------------ dex rosters

export interface RosterEntry { number: number; species: Species }

export function dexRoster(dex: DexDef): RosterEntry[] {
  const c = catalog();
  const d = c.dexes[dex.source];
  if (!d) return [];
  return d.entries
    .filter(([, id]) => !dex.maxSpecies || id <= dex.maxSpecies)
    .map(([n, id]) => ({ number: n, species: c.speciesById.get(id)! }))
    .filter((e) => e.species);
}

/** All species in any of a game's dexes (DLC dexes included). */
export function gameSpeciesIds(game: GameKey, opts: { includeDlc?: boolean; nationalForY?: boolean } = {}): Set<number> {
  const ids = new Set<number>();
  for (const dex of GAMES[game].dexes) {
    if (dex.dlc && opts.includeDlc === false) continue;
    if (dex.key === "national-6" && opts.nationalForY === false) continue;
    for (const e of dexRoster(dex)) ids.add(e.species.id);
  }
  return ids;
}

// ------------------------------------------------------------------ forms

const EXCLUDED_FORM = /-(gmax|totem|totem-.*|starter|cap|rock-star|belle|pop-star|phd|libre|cosplay|eternamax)$|^(pikachu-.*-cap)$/;

export interface FormEntry { key: string; form: FormRow; speciesId: number; label: string }

/**
 * Optional alternate-form checklist for a species in a game. Excludes battle-only,
 * Mega and Gigantamax forms and forms introduced after the game.
 */
export function collectibleForms(speciesId: number, game: GameKey): FormEntry[] {
  const c = catalog();
  const s = c.speciesById.get(speciesId);
  if (!s) return [];
  const maxVg = VERSION_GROUP_ORDER.indexOf(LAST_VG_FOR_GAME[game]);
  const def = defaultVariety(s).slug;
  return (c.formsBySpecies.get(speciesId) ?? [])
    .filter((f) => !(f.isDefault && f.pokemon === def))
    .filter((f) => !f.battleOnly && !f.mega && !EXCLUDED_FORM.test(f.slug))
    .filter((f) => {
      const i = VERSION_GROUP_ORDER.indexOf(f.versionGroup);
      return i >= 0 && i <= maxVg;
    })
    .map((f) => ({ key: `f:${f.slug}`, form: f, speciesId, label: f.name && f.name !== f.slug ? f.name : varietyLabel(f.pokemon) }));
}
