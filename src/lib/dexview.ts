import { collectibleForms, dexRoster, defaultVariety, gameSpeciesIds, getSpecies, type RosterEntry } from "./catalog";
import { acquisitionReport, DIRECT, type AcqCategory, type Acquisition } from "./acquisition";
import { GAMES, GALAR_EARLY_ROUTES, WILD_AREA_LOCATIONS, type DexDef } from "./games";
import { dexStats, getProgressMap, getUnlocked, optionalStats, saveDexes, saveDlc, listSaves, type ProgressRow, type Save } from "./progress";

export type DexMode = "base" | "forms" | "shiny";
export type DexFilter = "all" | "missing" | "not-stored" | "not-seen" | "stored";

export interface DexRow {
  entry: string; shiny: boolean; number: number; speciesId: number; slug: string; name: string; pokemonId: number;
  types: string[]; label: string; seen: boolean; caught: boolean; stored: boolean;
  box: string | null; slot: string | null; notes: string | null; trade_count: number;
}

export function findDex(save: Save, key: string | undefined): (DexDef & { locked: boolean }) | undefined {
  const dexes = saveDexes(save);
  return dexes.find((d) => d.key === key) ?? dexes.find((d) => !d.locked);
}

function row(e: RosterEntry, entry: string, shiny: boolean, label: string, pokemonSlug: string | null, p?: ProgressRow): DexRow {
  const v = (pokemonSlug && e.species.varieties.find((x) => x.slug === pokemonSlug)) || defaultVariety(e.species);
  return {
    entry, shiny, number: e.number, speciesId: e.species.id, slug: e.species.slug, name: e.species.name, pokemonId: v.id,
    types: v.types, label, seen: !!p?.seen, caught: !!p?.caught, stored: !!p?.stored, box: p?.box ?? null,
    slot: p?.slot ?? null, notes: p?.notes ?? null, trade_count: p?.trade_count ?? 0,
  };
}

export function livingDexView(save: Save, dexKey: string | undefined, mode: DexMode = "base", filter: DexFilter = "all", q = "") {
  const dex = findDex(save, dexKey)!;
  const roster = dexRoster(dex);
  const progress = getProgressMap(save.id);
  let rows: DexRow[] = [];
  for (const e of roster) {
    if (mode === "base") rows.push(row(e, `s:${e.species.id}`, false, e.species.name, null, progress.get(`s:${e.species.id}|0`)));
    else if (mode === "shiny") rows.push(row(e, `s:${e.species.id}`, true, `${e.species.name} ★`, null, progress.get(`s:${e.species.id}|1`)));
    else for (const f of collectibleForms(e.species.id, save.game)) rows.push(row(e, f.key, false, f.label, f.form.pokemon, progress.get(`${f.key}|0`)));
  }
  const ql = q.trim().toLowerCase();
  if (ql) rows = rows.filter((r) => r.label.toLowerCase().includes(ql) || String(r.number) === ql || String(r.speciesId) === ql);
  if (filter === "missing") rows = rows.filter((r) => !r.caught);
  if (filter === "not-stored") rows = rows.filter((r) => !r.stored);
  if (filter === "not-seen") rows = rows.filter((r) => !r.seen);
  if (filter === "stored") rows = rows.filter((r) => r.stored);
  return { dex, rows, stats: dexStats(roster, progress), optional: optionalStats(roster, save.game, progress), dexes: saveDexes(save) };
}

// ------------------------------------------------------------------ Catch Next

export interface CatchFilters {
  dex?: string;
  location?: string;
  category?: AcqCategory | "";
  method?: string;
  unlockedOnly?: boolean;
  catchableNow?: boolean;
  excludeWildArea?: boolean;
  earlyRoutes?: boolean; // SwSh Routes 1–4
  includePostgame?: boolean;
}

export interface CatchItem {
  speciesId: number; slug: string; name: string; number: number; pokemonId: number; types: string[]; seen: boolean;
  status: string; acquisitions: Acquisition[]; evolutionPaths: ReturnType<typeof acquisitionReport>["evolutionPaths"];
  breedFrom: { id: number; name: string } | null; exclusiveToCounterpart: boolean; requiresDlc: string | null;
  dlcLocked: boolean; notes: string[]; catchableNow: boolean;
}

export function catchNext(save: Save, f: CatchFilters = {}) {
  const game = GAMES[save.game];
  const dlc = saveDlc(save);
  const unlocked = getUnlocked(save.id);
  const progress = getProgressMap(save.id);
  const postgameOk = f.includePostgame ?? !!save.postgame;

  const dexes = f.dex ? saveDexes(save).filter((d) => d.key === f.dex && !d.locked) : saveDexes(save).filter((d) => !d.locked && d.key !== "national-6");
  const seen = new Set<number>();
  const roster: RosterEntry[] = [];
  for (const d of dexes) for (const e of dexRoster(d)) if (!seen.has(e.species.id)) { seen.add(e.species.id); roster.push(e); }
  const inDex = gameSpeciesIds(save.game);

  const locOk = (loc?: string) => {
    if (!loc) return !f.location && !f.unlockedOnly && !f.earlyRoutes;
    if (f.location && loc !== f.location) return false;
    if (f.excludeWildArea && WILD_AREA_LOCATIONS.has(loc)) return false;
    if (f.earlyRoutes && !GALAR_EARLY_ROUTES.includes(loc)) return false;
    if (f.unlockedOnly && !unlocked.has(loc)) return false;
    return true;
  };
  const acqOk = (a: Acquisition) =>
    locOk(a.location) && (!f.category || a.category === f.category) && (!f.method || a.method === f.method) && (postgameOk || !a.postgame);

  const items: CatchItem[] = [];
  for (const e of roster) {
    const p = progress.get(`s:${e.species.id}|0`);
    if (p?.caught) continue;
    const rep = acquisitionReport(e.species.id, { game: save.game, dlc }, inDex.has(e.species.id));
    const acquisitions = rep.acquisitions.filter(acqOk);
    const evolutionPaths = rep.evolutionPaths
      .map((ep) => ({ ...ep, fromAcquisitions: ep.fromAcquisitions.filter(acqOk) }))
      .filter((ep) => ep.fromAcquisitions.length);
    const catchable = acquisitions.some((a) => DIRECT.includes(a.category) && unlocked.has(a.location ?? "") && (postgameOk || !a.postgame));

    const anyLocFilter = !!(f.location || f.unlockedOnly || f.earlyRoutes || f.category || f.method);
    if (f.catchableNow && !catchable) continue;
    if (anyLocFilter && !acquisitions.length && !(f.category === "evolution" && evolutionPaths.length) && !(!f.category && evolutionPaths.length)) continue;
    if (f.category === "evolution" && !evolutionPaths.length) continue;
    if (f.category === "version-trade" && !rep.exclusiveToCounterpart) continue;
    if (f.category === "breed" && !rep.breedFrom) continue;
    if (f.category === "unknown" && rep.status !== "unknown" && rep.status !== "transfer") continue;

    const v = defaultVariety(e.species);
    items.push({
      speciesId: e.species.id, slug: e.species.slug, name: e.species.name, number: e.number, pokemonId: v.id, types: v.types,
      seen: !!p?.seen, status: rep.status, acquisitions: f.category === "evolution" ? [] : acquisitions,
      evolutionPaths, breedFrom: rep.breedFrom ? { id: rep.breedFrom.id, name: rep.breedFrom.name } : null,
      exclusiveToCounterpart: rep.exclusiveToCounterpart, requiresDlc: rep.requiresDlc, dlcLocked: rep.dlcLocked,
      notes: rep.notes, catchableNow: catchable,
    });
  }
  return { game, items, unlockedCount: unlocked.size, postgameOk };
}

// ------------------------------------------------------------------ Trade list

export interface TradeRow {
  saveId: number; saveName: string; game: string; speciesId: number; name: string; slug: string; pokemonId: number;
  kind: "need" | "offer"; quantity: number; detail: string; entry: string; shiny: boolean;
}

export function tradeList(save: Save): TradeRow[] {
  const game = GAMES[save.game];
  const progress = getProgressMap(save.id);
  const out: TradeRow[] = [];
  const inDex = gameSpeciesIds(save.game);
  const dlc = saveDlc(save);
  const roster = new Set<number>();
  for (const d of saveDexes(save)) if (!d.locked) for (const e of dexRoster(d)) roster.add(e.species.id);
  for (const id of roster) {
    if (progress.get(`s:${id}|0`)?.caught) continue;
    const rep = acquisitionReport(id, { game: save.game, dlc }, inDex.has(id));
    if (!rep.exclusiveToCounterpart) continue;
    const s = getSpecies(id)!;
    out.push({ saveId: save.id, saveName: save.name, game: game.name, speciesId: id, name: s.name, slug: s.slug, pokemonId: defaultVariety(s).id, kind: "need", quantity: 1, detail: `${game.counterpartName} exclusive`, entry: `s:${id}`, shiny: false });
  }
  for (const p of progress.values()) {
    if (p.trade_count <= 0) continue;
    const m = /^s:(\d+)$/.exec(p.entry);
    const s = m ? getSpecies(Number(m[1])) : undefined;
    const formSlug = p.entry.startsWith("f:") ? p.entry.slice(2) : null;
    const sp = s ?? (formSlug ? getSpecies(formSlug.split("-")[0]) : undefined);
    if (!sp) continue;
    out.push({
      saveId: save.id, saveName: save.name, game: game.name, speciesId: sp.id, name: `${sp.name}${formSlug ? ` (${formSlug})` : ""}${p.shiny ? " ★" : ""}`,
      slug: sp.slug, pokemonId: defaultVariety(sp).id, kind: "offer", quantity: p.trade_count, detail: p.notes ?? "Duplicate available", entry: p.entry, shiny: !!p.shiny,
    });
  }
  return out.sort((a, b) => (a.kind === b.kind ? a.speciesId - b.speciesId : a.kind === "need" ? -1 : 1));
}

export function allTradeLists(saveIds?: number[]) {
  return listSaves().filter((s) => !saveIds || saveIds.includes(s.id)).flatMap(tradeList);
}
