import { catalog, getSpecies, locationName, titleCase, varietyLabel, type Encounter, type EvolutionEdge, type Species } from "./catalog";
import { GAMES, WILD_AREA_LOCATIONS, type DlcKey, type GameKey } from "./games";
import { curatedGiftsFor, type CuratedGift } from "./curated";

// Classifies how a species can be obtained in a specific game, using PokéAPI
// encounter data (plus small sourced supplements). Never guesses: if no source
// covers a species the result is "unknown".

export type AcqCategory =
  | "wild" | "static" | "gift" | "fossil" | "npc-trade" | "raid" | "friend-safari"
  | "evolution" | "breed" | "version-trade" | "transfer" | "unknown";

export const CATEGORY_LABEL: Record<AcqCategory, string> = {
  wild: "Wild encounter",
  static: "One-time encounter",
  gift: "Gift",
  fossil: "Fossil",
  "npc-trade": "In-game trade",
  raid: "Max Raid / Dynamax Adventure",
  "friend-safari": "Friend Safari",
  evolution: "Evolve",
  breed: "Breed",
  "version-trade": "Trade from other version",
  transfer: "Transfer",
  unknown: "Unknown",
};

/** Categories that count as a "direct encounter" for Catchable Now. */
export const DIRECT: AcqCategory[] = ["wild", "static"];

const WILD_METHODS = new Set([
  "walk", "surf", "old-rod", "good-rod", "super-rod", "rock-smash", "horde", "yellow-flowers", "red-flowers",
  "purple-flowers", "rough-terrain", "rustling-bush-ambush", "ceiling-ambush", "ground-ambush", "trash-can-ambush",
  "sky-ambush", "berry-trees", "overworld", "overworld-dirt", "overworld-flying", "overworld-water", "bubbling-spots",
  "wanderer", "wanderer-water", "chase-water",
]);

export const METHOD_LABEL: Record<string, string> = {
  walk: "Grass / walking", surf: "Surfing", "old-rod": "Old Rod", "good-rod": "Good Rod", "super-rod": "Super Rod",
  "rock-smash": "Rock Smash", horde: "Horde", "yellow-flowers": "Yellow flowers", "red-flowers": "Red flowers",
  "purple-flowers": "Purple flowers", "rough-terrain": "Rough terrain", "rustling-bush-ambush": "Rustling bush",
  "ceiling-ambush": "Ceiling ambush", "ground-ambush": "Ground ambush", "trash-can-ambush": "Trash can",
  "sky-ambush": "Sky ambush", "berry-trees": "Berry tree", overworld: "Overworld (land)", "overworld-dirt": "Overworld (dirt)",
  "overworld-flying": "Overworld (flying)", "overworld-water": "Overworld (water)", "bubbling-spots": "Fishing (bubbling spot)",
  wanderer: "Wanderer (land)", "wanderer-water": "Wanderer (water)", "chase-water": "Chases you (water)",
  static: "Static encounter", gift: "Gift", "npc-trade": "In-game trade", "max-raid": "Max Raid Battle",
  "dynamax-adventure": "Dynamax Adventure",
};

export function methodCategory(e: Pick<Encounter, "m" | "c">): AcqCategory {
  const c = e.c ?? [];
  if (c.some((x) => x.startsWith("friend-safari"))) return "friend-safari";
  if (e.m === "gift") return c.some((x) => x.startsWith("item-fossilized")) ? "fossil" : "gift";
  if (e.m === "static") return "static";
  if (e.m === "npc-trade") return "npc-trade";
  if (e.m === "max-raid" || e.m === "dynamax-adventure") return "raid";
  if (WILD_METHODS.has(e.m)) return "wild";
  return "unknown";
}

export function isPostgame(e: Pick<Encounter, "c">): boolean {
  const c = e.c ?? [];
  if (c.includes("story-progress-before-hall-of-fame")) return false;
  return c.some((x) => x === "story-progress-hall-of-fame" || x.startsWith("friend-safari"));
}

const CONDITION_TEXT: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^story-progress-hall-of-fame$/, () => "After entering the Hall of Fame"],
  [/^story-progress-before-hall-of-fame$/, () => "Before the Hall of Fame"],
  [/^story-progress-(.+)$/, (m) => `Story: ${titleCase(m[1])}`],
  [/^starter-(.+)$/, (m) => `If your starter was ${titleCase(m[1])}`],
  [/^trade-(.+)$/, (m) => `Trade away a ${varietyLabel(m[1])}`],
  [/^item-fossilized-(.+)$/, (m) => `Needs Fossilized ${titleCase(m[1])}`],
  [/^item-(.+)$/, (m) => `Needs ${titleCase(m[1])}`],
  [/^friend-safari-slot-(\d)$/, (m) => `Friend Safari slot ${m[1]} (needs a friend with that safari type)`],
  [/^other-found-11-times-roaming$/, () => "After encountering the roaming bird repeatedly"],
  [/^save-data-from-(.+)$/, (m) => `With ${titleCase(m[1])} save data`],
  [/^other-(.+)$/, (m) => titleCase(m[1])],
  [/^trash-can-type-(.+)$/, (m) => `Trash can (${m[1]})`],
  [/^alolan-diglett-found-(\d+)$/, (m) => `After finding ${m[1]} Alolan Diglett`],
];

export function conditionText(c: string): string {
  for (const [re, fn] of CONDITION_TEXT) {
    const m = c.match(re);
    if (m) return fn(m);
  }
  return titleCase(c);
}

export function evolutionText(d: Record<string, unknown>): string {
  const parts: string[] = [];
  const trig = d.trigger as string | undefined;
  if (trig === "level-up") parts.push(d.min_level ? `Level ${d.min_level}` : "Level up");
  else if (trig === "use-item") parts.push(`Use ${titleCase(String(d.item))}`);
  else if (trig === "trade") parts.push("Trade");
  else if (trig === "shed") parts.push("Level 20 with an empty party slot and a Poké Ball");
  else if (trig) parts.push(titleCase(trig));
  if (d.held_item) parts.push(`holding ${titleCase(String(d.held_item))}`);
  if (d.trade_species) parts.push(`for ${titleCase(String(d.trade_species))}`);
  if (d.min_happiness) parts.push("with high friendship");
  if (d.min_affection) parts.push("with high affection");
  if (d.min_beauty) parts.push("with high Beauty");
  if (d.time_of_day) parts.push(`during the ${d.time_of_day}`);
  if (d.known_move) parts.push(`knowing ${titleCase(String(d.known_move))}`);
  if (d.known_move_type) parts.push(`knowing a ${titleCase(String(d.known_move_type))}-type move`);
  if (d.location) parts.push(`at ${titleCase(String(d.location))}`);
  if (d.gender === 1) parts.push("(female)");
  if (d.gender === 2) parts.push("(male)");
  if (d.needs_overworld_rain) parts.push("while raining");
  if (d.turn_upside_down) parts.push("with the console upside down");
  if (d.party_species) parts.push(`with ${titleCase(String(d.party_species))} in party`);
  if (d.party_type) parts.push(`with a ${titleCase(String(d.party_type))}-type in party`);
  if (typeof d.relative_physical_stats === "number")
    parts.push(d.relative_physical_stats > 0 ? "(Attack > Defense)" : d.relative_physical_stats < 0 ? "(Attack < Defense)" : "(Attack = Defense)");
  return parts.join(" ") || "Special condition";
}

// ------------------------------------------------------------------ core

export interface Acquisition {
  category: AcqCategory;
  label: string;
  location?: string;
  locationName?: string;
  method?: string;
  methodLabel?: string;
  levels?: string;
  chance?: number;
  requirements: string[];
  postgame: boolean;
  dlc?: DlcKey;
  pokemon?: string; // variety slug actually encountered
  fromSpecies?: number; // for evolution
  sources: { label: string; url: string }[];
}

export interface AcquisitionContext {
  game: GameKey;
  dlc?: { ioa: boolean; ct: boolean };
}

const POKEAPI_SRC = (slug: string) => ({ label: "PokéAPI encounters", url: `https://pokeapi.co/api/v2/pokemon/${slug}/encounters` });
const BULBA = (name: string) => ({ label: "Bulbapedia", url: `https://bulbapedia.bulbagarden.net/wiki/${encodeURIComponent(name.replace(/ /g, "_"))}_(Pok%C3%A9mon)` });

function encounterToAcq(e: Encounter): Acquisition {
  const cat = methodCategory(e);
  const reqs = (e.c ?? []).filter((c) => c !== "story-progress-before-hall-of-fame").map(conditionText);
  if (e.w?.length && e.w.length < 9) reqs.push(`Weather: ${e.w.map(titleCase).join(", ")}`);
  if (e.s?.length) reqs.push(`Den stars: ${e.s.join(", ")}`);
  return {
    category: cat,
    label: CATEGORY_LABEL[cat],
    location: e.loc,
    locationName: locationName(e.loc),
    method: e.m,
    methodLabel: METHOD_LABEL[e.m] ?? titleCase(e.m),
    levels: e.min === e.max ? `Lv. ${e.min}` : `Lv. ${e.min}–${e.max}`,
    chance: e.ch,
    requirements: [...new Set(reqs)],
    postgame: isPostgame(e),
    dlc: e.dlc,
    pokemon: e.p,
    sources: [POKEAPI_SRC(e.p)],
  };
}

function curatedToAcq(c: CuratedGift): Acquisition {
  const cat: AcqCategory = c.method === "fossil" ? "fossil" : c.method === "npc-trade" ? "npc-trade" : c.method === "static" ? "static" : "gift";
  return {
    category: cat,
    label: CATEGORY_LABEL[cat],
    location: c.location ?? undefined,
    locationName: c.locationName ?? (c.location ? locationName(c.location) : undefined),
    method: c.method,
    methodLabel: CATEGORY_LABEL[cat],
    requirements: [c.requirement, c.choiceGroup ? `Choose one: ${c.choiceGroup}` : null].filter(Boolean) as string[],
    postgame: !!c.postgame,
    pokemon: c.pokemon,
    sources: [{ label: "Curated (sourced)", url: c.source }],
  };
}

function dlcAllowed(e: { dlc?: DlcKey }, dlc?: { ioa: boolean; ct: boolean }) {
  if (!e.dlc || !dlc) return true;
  return dlc[e.dlc];
}

/** Raw encounters for a species in an exact version ("x", "y", "sword", "shield"). */
export function versionEncounters(speciesId: number, version: string): Encounter[] {
  return (catalog().encountersBySpecies.get(speciesId) ?? []).filter((e) => e.g === version);
}

/** Direct (non-evolution) acquisitions in a version. */
export function directAcquisitions(speciesId: number, version: string, dlc?: { ioa: boolean; ct: boolean }): Acquisition[] {
  const out = versionEncounters(speciesId, version).filter((e) => dlcAllowed(e, dlc)).map(encounterToAcq);
  const s = getSpecies(speciesId);
  if (s) {
    const covered = new Set(out.filter((a) => a.category !== "wild").map((a) => `${a.category}|${a.location}`));
    for (const c of curatedGiftsFor(version, s)) {
      const a = curatedToAcq(c);
      if (!covered.has(`${a.category}|${a.location}`)) out.push(a);
    }
  }
  return out;
}

const obtainCache = new Map<string, boolean>();

/** Whether a species can be obtained in a version (directly or by evolving something obtainable). */
export function obtainableIn(speciesId: number, version: string, dlc?: { ioa: boolean; ct: boolean }, depth = 0): boolean {
  const key = `${speciesId}|${version}|${dlc ? `${+dlc.ioa}${+dlc.ct}` : "all"}`;
  const hit = obtainCache.get(key);
  if (hit !== undefined) return hit;
  let ok = directAcquisitions(speciesId, version, dlc).length > 0;
  if (!ok && depth < 4) {
    for (const edge of catalog().evoFrom.get(speciesId) ?? []) {
      if (obtainableIn(edge.from, version, dlc, depth + 1)) { ok = true; break; }
    }
  }
  if (!ok) ok = breedSource(speciesId, version, dlc) !== null;
  obtainCache.set(key, ok);
  return ok;
}

/**
 * Breeding: the base stage of a family can be hatched from an Egg laid by any
 * directly obtainable member of that family. Legendary/mythical species excluded.
 */
export function breedSource(speciesId: number, version: string, dlc?: { ioa: boolean; ct: boolean }): Species | null {
  const c = catalog();
  const s = c.speciesById.get(speciesId);
  if (!s || s.legendary || s.mythical || (c.evoFrom.get(speciesId)?.length ?? 0) > 0) return null;
  const queue = (c.evoTo.get(speciesId) ?? []).map((e) => e.to);
  const seen = new Set<number>();
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const d = c.speciesById.get(id);
    if (d && !d.baby && directAcquisitions(id, version, dlc).length) return d;
    for (const e of c.evoTo.get(id) ?? []) queue.push(e.to);
  }
  return null;
}

export interface SpeciesAcquisitionReport {
  speciesId: number;
  game: GameKey;
  acquisitions: Acquisition[];
  evolutionPaths: { from: Species; steps: { from: Species; to: Species; text: string[] }[]; fromAcquisitions: Acquisition[] }[];
  exclusiveToCounterpart: boolean;
  exclusiveToThisVersion: boolean;
  requiresDlc: DlcKey | null;
  dlcLocked: boolean;
  inGameDex: boolean;
  breedFrom: Species | null;
  status: "direct" | "evolution" | "breed" | "version-trade" | "transfer" | "unknown";
  notes: string[];
}

function pathTo(speciesId: number): EvolutionEdge[][] {
  // All upward paths: [[edge(parent->s)], [edge(grand->parent), edge(parent->s)], ...]
  const out: EvolutionEdge[][] = [];
  const walk = (id: number, acc: EvolutionEdge[]) => {
    for (const e of catalog().evoFrom.get(id) ?? []) {
      const next = [e, ...acc];
      out.push(next);
      if (next.length < 3) walk(e.from, next);
    }
  };
  walk(speciesId, []);
  return out;
}

export function acquisitionReport(speciesId: number, ctx: AcquisitionContext, inGameDex: boolean): SpeciesAcquisitionReport {
  const game = GAMES[ctx.game];
  const fullDlc = { ioa: true, ct: true };
  const dlc = game.hasDlc ? (ctx.dlc ?? fullDlc) : undefined;
  const notes: string[] = [];

  const acquisitions = directAcquisitions(speciesId, ctx.game, dlc);
  const evolutionPaths: SpeciesAcquisitionReport["evolutionPaths"] = [];
  for (const p of pathTo(speciesId)) {
    const base = getSpecies(p[0].from)!;
    const baseAcq = directAcquisitions(base.id, ctx.game, dlc);
    if (!baseAcq.length) continue;
    evolutionPaths.push({
      from: base,
      steps: p.map((e) => ({ from: getSpecies(e.from)!, to: getSpecies(e.to)!, text: e.details.map(evolutionText) })),
      fromAcquisitions: baseAcq,
    });
  }

  // Best route first: paths whose base is obtainable before the postgame, then fewest steps.
  const rank = (list: Acquisition[]) => (list.some((a) => !a.postgame && a.category !== "friend-safari") ? 0 : 1);
  evolutionPaths.sort((a, b) => rank(a.fromAcquisitions) - rank(b.fromAcquisitions) || a.steps.length - b.steps.length);
  for (const p of evolutionPaths) p.fromAcquisitions.sort(acqOrder);
  acquisitions.sort(acqOrder);

  const thisOk = obtainableIn(speciesId, ctx.game, game.hasDlc ? fullDlc : undefined);
  const otherOk = obtainableIn(speciesId, game.counterpart, game.hasDlc ? fullDlc : undefined);
  const exclusiveToCounterpart = !thisOk && otherOk;
  const exclusiveToThisVersion = thisOk && !otherOk;

  // DLC requirement: obtainable with DLC but not without it.
  let requiresDlc: DlcKey | null = null;
  if (game.hasDlc && thisOk && !obtainableIn(speciesId, ctx.game, { ioa: false, ct: false })) {
    requiresDlc = obtainableIn(speciesId, ctx.game, { ioa: true, ct: false }) ? "ioa" : "ct";
  }
  const dlcLocked = !!requiresDlc && !!dlc && !dlc[requiresDlc];

  const breedFrom = breedSource(speciesId, ctx.game, dlc);
  const sp = getSpecies(speciesId);
  let status: SpeciesAcquisitionReport["status"];
  if (acquisitions.length) status = "direct";
  else if (evolutionPaths.length) status = "evolution";
  else if (breedFrom) status = "breed";
  else if (exclusiveToCounterpart) status = "version-trade";
  else if (!thisOk && !otherOk && ctx.game === "y" && !sp?.mythical) status = "transfer";
  else status = "unknown";

  if (status === "transfer")
    notes.push("Not found in X/Y source data. It may come from Friend Safari slots PokéAPI doesn't cover, or need Poké Transporter / Poké Bank. Treat as unknown.");
  if (breedFrom && getSpecies(speciesId)?.baby)
    notes.push("Some baby Pokémon only hatch if the parent holds a specific incense.");
  if (status === "unknown")
    notes.push(sp?.mythical ? "Mythical Pokémon — usually event-only; sources don't cover an in-game method." : "Acquisition info unknown: sources do not cover this species in this game.");
  if (!inGameDex && game.region === "galar") notes.push("Not in the Galar, Isle of Armor or Crown Tundra Pokédex.");
  if (dlcLocked) notes.push(`Requires ${requiresDlc === "ioa" ? "The Isle of Armor" : "The Crown Tundra"}, which this save doesn't own.`);
  if (ctx.game === "y" && versionEncounters(speciesId, "y").some((e) => (e.c ?? []).some((c) => c.startsWith("friend-safari"))))
    notes.push("Friend Safari slots depend on your friends' safari types and appear after the Hall of Fame.");

  return { speciesId, game: ctx.game, acquisitions, evolutionPaths, exclusiveToCounterpart, exclusiveToThisVersion, requiresDlc, dlcLocked, inGameDex, breedFrom, status, notes };
}

const CAT_ORDER: AcqCategory[] = ["wild", "static", "gift", "fossil", "npc-trade", "raid", "friend-safari"];
/** Pre-postgame first, then by category usefulness. Stable for equal keys. */
export function acqOrder(a: Acquisition, b: Acquisition) {
  return +a.postgame - +b.postgame || CAT_ORDER.indexOf(a.category) - CAT_ORDER.indexOf(b.category);
}

export const bulbapediaSpeciesLink = (s: Species) => BULBA(s.name);

/** Locations with any encounters in a game (respects Wild Area exclusion). */
export function gameLocations(game: GameKey, opts: { excludeWildArea?: boolean } = {}): { slug: string; name: string; dlc?: DlcKey }[] {
  const seen = new Map<string, DlcKey | undefined>();
  for (const e of catalog().encounters) {
    if (e.g !== game) continue;
    if (opts.excludeWildArea && WILD_AREA_LOCATIONS.has(e.loc)) continue;
    if (!seen.has(e.loc) || (seen.get(e.loc) && !e.dlc)) seen.set(e.loc, e.dlc);
  }
  return [...seen.entries()]
    .map(([slug, dlc]) => ({ slug, name: locationName(slug), dlc }))
    .sort((a, b) => routeSortKey(a.slug, a.name).localeCompare(routeSortKey(b.slug, b.name)));
}

function routeSortKey(slug: string, name: string) {
  const m = slug.match(/route-(\d+)/);
  return m ? `0-${m[1].padStart(3, "0")}` : `1-${name}`;
}
