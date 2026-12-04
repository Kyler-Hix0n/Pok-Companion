import { db, getSetting, setSetting, tx } from "./db";
import { GAMES, isGameKey, type DexDef, type GameKey } from "./games";
import { collectibleForms, dexRoster, type RosterEntry } from "./catalog";

export interface Save {
  id: number; game: GameKey; name: string; dlc_ioa: number; dlc_ct: number; postgame: number;
  created_at: string; updated_at: string;
}

export interface ProgressRow {
  save_id: number; entry: string; shiny: number; seen: number; caught: number; stored: number;
  box: string | null; slot: string | null; notes: string | null; trade_count: number; updated_at: string;
}

export class ValidationError extends Error {
  status = 400;
}

// ------------------------------------------------------------------ saves

export function listSaves(): Save[] {
  return db().prepare("SELECT * FROM saves ORDER BY game, name").all() as unknown as Save[];
}

export function getSave(id: number): Save | undefined {
  return db().prepare("SELECT * FROM saves WHERE id = ?").get(id) as unknown as Save | undefined;
}

export function createSave(input: { game: string; name: string; dlc_ioa?: boolean; dlc_ct?: boolean; postgame?: boolean }): Save {
  if (!isGameKey(input.game)) throw new ValidationError("Game must be y, sword or shield");
  const name = input.name?.trim();
  if (!name) throw new ValidationError("Save name is required");
  const hasDlc = GAMES[input.game].hasDlc;
  const r = db()
    .prepare("INSERT INTO saves (game, name, dlc_ioa, dlc_ct, postgame) VALUES (?, ?, ?, ?, ?)")
    .run(input.game, name.slice(0, 60), hasDlc && input.dlc_ioa ? 1 : 0, hasDlc && input.dlc_ct ? 1 : 0, input.postgame ? 1 : 0);
  const save = getSave(Number(r.lastInsertRowid))!;
  if (!getActiveSaveId()) setActiveSave(save.id);
  return save;
}

export function updateSave(id: number, patch: { name?: string; dlc_ioa?: boolean; dlc_ct?: boolean; postgame?: boolean }): Save {
  const s = getSave(id);
  if (!s) throw new ValidationError("Save not found");
  const hasDlc = GAMES[s.game].hasDlc;
  const name = patch.name?.trim() || s.name;
  db()
    .prepare("UPDATE saves SET name = ?, dlc_ioa = ?, dlc_ct = ?, postgame = ?, updated_at = datetime('now') WHERE id = ?")
    .run(
      name.slice(0, 60),
      hasDlc && (patch.dlc_ioa ?? !!s.dlc_ioa) ? 1 : 0,
      hasDlc && (patch.dlc_ct ?? !!s.dlc_ct) ? 1 : 0,
      (patch.postgame ?? !!s.postgame) ? 1 : 0,
      id,
    );
  return getSave(id)!;
}

export function deleteSave(id: number) {
  db().prepare("DELETE FROM saves WHERE id = ?").run(id);
  if (getActiveSaveId() === id) setActiveSave(listSaves()[0]?.id ?? null);
}

export function getActiveSaveId(): number | null {
  const id = getSetting<number | null>("activeSaveId", null);
  return id && getSave(id) ? id : null;
}
export function getActiveSave(): Save | null {
  const id = getActiveSaveId();
  return id ? getSave(id) ?? null : listSaves()[0] ?? null;
}
export function setActiveSave(id: number | null) {
  if (id !== null && !getSave(id)) throw new ValidationError("Save not found");
  setSetting("activeSaveId", id);
}

export const saveDlc = (s: Save) => ({ ioa: !!s.dlc_ioa, ct: !!s.dlc_ct });

/** Dexes visible for a save (DLC dexes only if owned). */
export function saveDexes(s: Save): (DexDef & { locked: boolean })[] {
  return GAMES[s.game].dexes.map((d) => ({ ...d, locked: !!d.dlc && !saveDlc(s)[d.dlc] }));
}

// ------------------------------------------------------------------ progress

export function getProgressMap(saveId: number): Map<string, ProgressRow> {
  const rows = db().prepare("SELECT * FROM progress WHERE save_id = ?").all(saveId) as unknown as ProgressRow[];
  return new Map(rows.map((r) => [`${r.entry}|${r.shiny}`, r]));
}

export function getProgress(saveId: number, entry: string, shiny = 0): ProgressRow | undefined {
  return db().prepare("SELECT * FROM progress WHERE save_id = ? AND entry = ? AND shiny = ?").get(saveId, entry, shiny) as unknown as
    | ProgressRow
    | undefined;
}

export interface ProgressPatch {
  seen?: boolean; caught?: boolean; stored?: boolean;
  box?: string | null; slot?: string | null; notes?: string | null; trade_count?: number;
}

const ENTRY_RE = /^(s:\d+|f:[a-z0-9-]+)$/;

/**
 * Update one entry. Invariants: stored ⇒ caught ⇒ seen.
 * Clearing "stored" keeps caught (specimen released/traded but obtained).
 * Clearing "caught" also clears stored; clearing "seen" clears everything.
 */
export function updateProgress(saveId: number, entry: string, shiny: boolean, patch: ProgressPatch): ProgressRow {
  if (!getSave(saveId)) throw new ValidationError("Save not found");
  if (!ENTRY_RE.test(entry)) throw new ValidationError("Invalid entry key");
  const cur = getProgress(saveId, entry, shiny ? 1 : 0);
  let seen = !!cur?.seen, caught = !!cur?.caught, stored = !!cur?.stored;
  if (patch.seen !== undefined) { seen = patch.seen; if (!seen) { caught = false; stored = false; } }
  if (patch.caught !== undefined) { caught = patch.caught; if (caught) seen = true; else stored = false; }
  if (patch.stored !== undefined) { stored = patch.stored; if (stored) { caught = true; seen = true; } }
  const box = patch.box !== undefined ? clean(patch.box) : cur?.box ?? null;
  const slot = patch.slot !== undefined ? clean(patch.slot) : cur?.slot ?? null;
  const notes = patch.notes !== undefined ? clean(patch.notes, 500) : cur?.notes ?? null;
  const trade = patch.trade_count !== undefined ? Math.max(0, Math.min(99, Math.floor(patch.trade_count))) : cur?.trade_count ?? 0;
  db()
    .prepare(
      `INSERT INTO progress (save_id, entry, shiny, seen, caught, stored, box, slot, notes, trade_count, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(save_id, entry, shiny) DO UPDATE SET seen=excluded.seen, caught=excluded.caught, stored=excluded.stored,
         box=excluded.box, slot=excluded.slot, notes=excluded.notes, trade_count=excluded.trade_count, updated_at=excluded.updated_at`,
    )
    .run(saveId, entry, shiny ? 1 : 0, +seen, +caught, +stored, box, slot, notes, trade);
  db().prepare("UPDATE saves SET updated_at = datetime('now') WHERE id = ?").run(saveId);
  return getProgress(saveId, entry, shiny ? 1 : 0)!;
}

function clean(v: string | null, max = 40) {
  const t = v?.toString().trim();
  return t ? t.slice(0, max) : null;
}

export function bulkUpdate(saveId: number, updates: { entry: string; shiny?: boolean; patch: ProgressPatch }[]) {
  return tx(() => updates.map((u) => updateProgress(saveId, u.entry, !!u.shiny, u.patch)));
}

// ------------------------------------------------------------------ completion

export interface DexStats { total: number; seen: number; caught: number; stored: number; pctCaught: number; pctStored: number }

/** Completion over the dex roster only (base species, non-shiny). Forms & shinies never enter the denominator. */
export function dexStats(roster: RosterEntry[], progress: Map<string, ProgressRow>): DexStats {
  let seen = 0, caught = 0, stored = 0;
  for (const e of roster) {
    const p = progress.get(`s:${e.species.id}|0`);
    if (p?.seen) seen++;
    if (p?.caught) caught++;
    if (p?.stored) stored++;
  }
  const total = roster.length;
  const pct = (n: number) => (total ? Math.round((n / total) * 1000) / 10 : 0);
  return { total, seen, caught, stored, pctCaught: pct(caught), pctStored: pct(stored) };
}

export function optionalStats(roster: RosterEntry[], game: GameKey, progress: Map<string, ProgressRow>) {
  let formsTotal = 0, formsStored = 0, shinyCaught = 0, shinyStored = 0;
  for (const e of roster) {
    for (const f of collectibleForms(e.species.id, game)) {
      formsTotal++;
      if (progress.get(`${f.key}|0`)?.stored) formsStored++;
    }
    const sh = progress.get(`s:${e.species.id}|1`);
    if (sh?.caught) shinyCaught++;
    if (sh?.stored) shinyStored++;
  }
  return { formsTotal, formsStored, shinyTotal: roster.length, shinyCaught, shinyStored };
}

export function saveSummary(s: Save) {
  const progress = getProgressMap(s.id);
  return saveDexes(s).map((d) => ({ dex: d, stats: dexStats(dexRoster(d), progress) }));
}

// ------------------------------------------------------------------ unlocked areas

export function getUnlocked(saveId: number): Set<string> {
  const rows = db().prepare("SELECT location FROM unlocked_areas WHERE save_id = ?").all(saveId) as { location: string }[];
  return new Set(rows.map((r) => r.location));
}

export function setUnlocked(saveId: number, locations: string[], unlocked: boolean) {
  tx(() => {
    const ins = db().prepare("INSERT OR IGNORE INTO unlocked_areas (save_id, location) VALUES (?, ?)");
    const del = db().prepare("DELETE FROM unlocked_areas WHERE save_id = ? AND location = ?");
    for (const l of locations) (unlocked ? ins : del).run(saveId, l);
  });
}
