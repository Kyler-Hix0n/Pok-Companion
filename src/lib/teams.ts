import { db, tx } from "./db";
import { GAMES, isGameKey, type GameKey } from "./games";
import { catalog, defaultVariety, gameSpeciesIds, getSpecies, titleCase, varietyLabel, type Species } from "./catalog";
import { acquisitionReport, CATEGORY_LABEL, evolutionText, type SpeciesAcquisitionReport } from "./acquisition";
import { getPokemonDetail, type PokemonDetail } from "./providers/pokeapi";
import { megaStoneForForm, megaStoneByItem } from "./curated";
import { getProgressMap, getSave, saveDlc, ValidationError } from "./progress";
import { MODELED_ABILITIES, NATURES, STATS, STAT_LABEL, type StatKey } from "./typechart";
import type { ExportMember } from "./showdown";

export interface Team { id: number; name: string; game: GameKey; save_id: number | null; notes: string | null; created_at: string; updated_at: string }
export interface Member {
  id: number; team_id: number; slot: number; species_id: number; pokemon: string; mega: string | null; nickname: string | null;
  level: number | null; ability: string | null; item: string | null; nature: string | null;
  evs: Partial<Record<StatKey, number>>; ivs: Partial<Record<StatKey, number>>; moves: string[]; shiny: number; gender: string | null; notes: string | null;
}
export interface Task {
  id: number; team_id: number; member_id: number | null; task_key: string | null; kind: string; label: string; detail: string | null;
  done: number; position: number; custom: number;
}

const parseMember = (r: any): Member => ({ ...r, evs: JSON.parse(r.evs), ivs: JSON.parse(r.ivs), moves: JSON.parse(r.moves) });

// ------------------------------------------------------------------ CRUD

export function listTeams(): (Team & { members: Member[] })[] {
  const teams = db().prepare("SELECT * FROM teams ORDER BY updated_at DESC").all() as unknown as Team[];
  return teams.map((t) => ({ ...t, members: getMembers(t.id) }));
}
export function getTeam(id: number): Team | undefined {
  return db().prepare("SELECT * FROM teams WHERE id = ?").get(id) as unknown as Team | undefined;
}
export function getMembers(teamId: number): Member[] {
  return (db().prepare("SELECT * FROM team_members WHERE team_id = ? ORDER BY slot").all(teamId) as any[]).map(parseMember);
}
export function getMember(id: number): Member | undefined {
  const r = db().prepare("SELECT * FROM team_members WHERE id = ?").get(id);
  return r ? parseMember(r) : undefined;
}

export function createTeam(input: { name: string; game: string; save_id?: number | null; notes?: string }): Team {
  if (!isGameKey(input.game)) throw new ValidationError("Game must be y, sword or shield");
  const name = input.name?.trim();
  if (!name) throw new ValidationError("Team name is required");
  const saveId = input.save_id ?? null;
  if (saveId) {
    const s = getSave(saveId);
    if (!s) throw new ValidationError("Linked save not found");
    if (s.game !== input.game) throw new ValidationError("Linked save must be for the same game");
  }
  const r = db().prepare("INSERT INTO teams (name, game, save_id, notes) VALUES (?, ?, ?, ?)").run(name.slice(0, 60), input.game, saveId, input.notes ?? null);
  return getTeam(Number(r.lastInsertRowid))!;
}

export function updateTeam(id: number, patch: { name?: string; save_id?: number | null; notes?: string | null }): Team {
  const t = getTeam(id);
  if (!t) throw new ValidationError("Team not found");
  const saveId = patch.save_id === undefined ? t.save_id : patch.save_id;
  if (saveId) {
    const s = getSave(saveId);
    if (!s || s.game !== t.game) throw new ValidationError("Linked save must exist and match the team's game");
  }
  db().prepare("UPDATE teams SET name = ?, save_id = ?, notes = ?, updated_at = datetime('now') WHERE id = ?")
    .run((patch.name?.trim() || t.name).slice(0, 60), saveId, patch.notes === undefined ? t.notes : patch.notes, id);
  return getTeam(id)!;
}

export function deleteTeam(id: number) {
  db().prepare("DELETE FROM teams WHERE id = ?").run(id);
}

export interface MemberInput {
  pokemon?: string; species_id?: number; mega?: string | null; nickname?: string | null; level?: number | null;
  ability?: string | null; item?: string | null; nature?: string | null; evs?: Partial<Record<StatKey, number>>;
  ivs?: Partial<Record<StatKey, number>>; moves?: string[]; shiny?: boolean; gender?: string | null; notes?: string | null;
}

function normalizeStats(o: Partial<Record<StatKey, number>> | undefined, max: number, total?: number) {
  const out: Partial<Record<StatKey, number>> = {};
  for (const s of STATS) {
    const v = o?.[s];
    if (v === undefined || v === null || Number.isNaN(Number(v))) continue;
    out[s] = Math.max(0, Math.min(max, Math.floor(Number(v))));
  }
  if (total !== undefined) {
    const sum = Object.values(out).reduce((a, b) => a + (b ?? 0), 0);
    if (sum > total) throw new ValidationError(`EVs total ${sum} exceeds ${total}`);
  }
  return out;
}

export function addMember(teamId: number, input: MemberInput): Member {
  const t = getTeam(teamId);
  if (!t) throw new ValidationError("Team not found");
  const count = (db().prepare("SELECT COUNT(*) AS n FROM team_members WHERE team_id = ?").get(teamId) as { n: number }).n;
  if (count >= 6) throw new ValidationError("A team can have at most six members");
  const s = input.pokemon ? getSpecies(input.pokemon) : input.species_id ? getSpecies(input.species_id) : undefined;
  if (!s) throw new ValidationError("Unknown Pokémon");
  const pokemon = input.pokemon && s.varieties.some((v) => v.slug === input.pokemon) ? input.pokemon : defaultVariety(s).slug;
  const slot = ((db().prepare("SELECT MAX(slot) AS m FROM team_members WHERE team_id = ?").get(teamId) as { m: number | null }).m ?? -1) + 1;
  const r = db().prepare("INSERT INTO team_members (team_id, slot, species_id, pokemon) VALUES (?, ?, ?, ?)").run(teamId, slot, s.id, pokemon);
  touch(teamId);
  const id = Number(r.lastInsertRowid);
  return Object.keys(input).length > 2 ? updateMember(id, { ...input, pokemon }) : getMember(id)!;
}

export function updateMember(id: number, input: MemberInput): Member {
  const m = getMember(id);
  if (!m) throw new ValidationError("Member not found");
  const s = getSpecies(m.species_id)!;
  let pokemon = m.pokemon;
  if (input.pokemon !== undefined) {
    if (!s.varieties.some((v) => v.slug === input.pokemon)) throw new ValidationError("Form doesn't belong to this species");
    pokemon = input.pokemon;
  }
  const mega = input.mega === undefined ? m.mega : input.mega || null;
  if (mega && !s.varieties.some((v) => v.slug === mega && /-mega/.test(v.slug))) throw new ValidationError("Not a Mega form of this species");
  const moves = input.moves === undefined ? m.moves : input.moves.filter(Boolean).slice(0, 4);
  if (input.moves && input.moves.filter(Boolean).length > 4) throw new ValidationError("Up to four moves");
  if (new Set(moves).size !== moves.length) throw new ValidationError("Duplicate moves");
  const nature = input.nature === undefined ? m.nature : input.nature || null;
  if (nature && !NATURES[nature]) throw new ValidationError("Unknown nature");
  const level = input.level === undefined ? m.level : input.level ? Math.max(1, Math.min(100, Math.floor(input.level))) : null;
  const evs = input.evs === undefined ? m.evs : normalizeStats(input.evs, 252, 510);
  const ivs = input.ivs === undefined ? m.ivs : normalizeStats(input.ivs, 31);
  const str = (v: string | null | undefined, cur: string | null, max = 40) => (v === undefined ? cur : v?.toString().trim().slice(0, max) || null);
  db().prepare(
    `UPDATE team_members SET pokemon=?, mega=?, nickname=?, level=?, ability=?, item=?, nature=?, evs=?, ivs=?, moves=?, shiny=?, gender=?, notes=? WHERE id=?`,
  ).run(
    pokemon, mega, str(input.nickname, m.nickname, 12), level, str(input.ability, m.ability), str(input.item, m.item), nature,
    JSON.stringify(evs), JSON.stringify(ivs), JSON.stringify(moves), input.shiny === undefined ? m.shiny : input.shiny ? 1 : 0,
    input.gender === undefined ? m.gender : ["M", "F"].includes(String(input.gender)) ? input.gender : null,
    str(input.notes, m.notes, 500), id,
  );
  touch(m.team_id);
  return getMember(id)!;
}

export function removeMember(id: number) {
  const m = getMember(id);
  if (!m) return;
  tx(() => {
    db().prepare("DELETE FROM team_members WHERE id = ?").run(id);
    const rest = getMembers(m.team_id);
    rest.forEach((r, i) => db().prepare("UPDATE team_members SET slot = ? WHERE id = ?").run(i, r.id));
  });
  touch(m.team_id);
}

const touch = (teamId: number) => db().prepare("UPDATE teams SET updated_at = datetime('now') WHERE id = ?").run(teamId);

// ------------------------------------------------------------------ legality

export type Legal = "legal" | "illegal" | "unknown" | "trade" | "transfer";
export interface Check { status: Legal; text: string }

export interface MemberAnalysis {
  member: Member;
  species: Species;
  label: string;
  types: string[];
  effectiveTypes: string[]; // after Mega Evolution if selected
  acquisition: SpeciesAcquisitionReport;
  availability: Check;
  form: Check;
  ability: Check & { modeled: boolean };
  item: Check;
  mega: Check | null;
  moves: { move: string; name: string; type?: string; check: Check }[];
  learnsetAvailable: boolean;
  detailError?: string;
  inSave: { seen: boolean; caught: boolean; stored: boolean } | null;
}

export function learnsetFor(detail: PokemonDetail, game: GameKey) {
  const vgs = game === "y" ? ["x-y"] : ["sword-shield", "the-isle-of-armor", "the-crown-tundra"];
  const out = new Map<string, { method: string; level: number }[]>();
  for (const vg of vgs) for (const l of detail.learnsets[vg] ?? []) out.set(l.move, [...(out.get(l.move) ?? []), l]);
  return out;
}

export function learnMethodText(ls: { method: string; level: number }[]) {
  return [...new Set(ls.map((l) => (l.method === "level-up" ? (l.level ? `Level ${l.level}` : "Level up / evolve") : l.method === "machine" ? "TM/TR" : l.method === "egg" ? "Egg move (breeding)" : l.method === "tutor" ? "Move Tutor" : titleCase(l.method))))].join(", ");
}

export async function analyzeMember(team: Team, m: Member): Promise<MemberAnalysis> {
  const game = GAMES[team.game];
  const species = getSpecies(m.species_id)!;
  const save = team.save_id ? getSave(team.save_id) : undefined;
  const dexIds = gameSpeciesIds(team.game);
  const acquisition = acquisitionReport(species.id, { game: team.game, dlc: save ? saveDlc(save) : undefined }, dexIds.has(species.id));
  const variety = species.varieties.find((v) => v.slug === m.pokemon) ?? defaultVariety(species);
  const megaVariety = m.mega ? species.varieties.find((v) => v.slug === m.mega) : undefined;

  // Availability
  let availability: Check;
  if (game.region === "galar" && !dexIds.has(species.id)) availability = { status: "unknown", text: "Not in Sword/Shield's Pokédexes; HOME transfer eligibility not verified" };
  else if (game.key === "y" && species.gen > 6) availability = { status: "illegal", text: "Introduced after Generation VI" };
  else if (acquisition.status === "direct" || acquisition.status === "evolution" || acquisition.status === "breed")
    availability = { status: "legal", text: acquisition.status === "direct" ? "Directly obtainable" : acquisition.status === "evolution" ? "Obtainable by evolving" : "Obtainable by breeding" };
  else if (acquisition.status === "version-trade") availability = { status: "trade", text: `Requires trading from ${game.counterpartName}` };
  else if (acquisition.status === "transfer") availability = { status: "transfer", text: "Not found in this game's data — may require transfer (unverified)" };
  else availability = { status: "unknown", text: "Acquisition unknown" };
  if (acquisition.dlcLocked) availability = { status: "illegal", text: `Needs ${acquisition.requiresDlc === "ioa" ? "Isle of Armor" : "Crown Tundra"} DLC (not owned on linked save)` };

  // Form
  const formRegion = /-(alola|galar|hisui|paldea)/.exec(variety.slug)?.[1];
  let form: Check = { status: "legal", text: "Default form" };
  if (variety.slug !== defaultVariety(species).slug) {
    if (game.key === "y" && formRegion) form = { status: "illegal", text: `${titleCase(formRegion)} forms don't exist in Generation VI` };
    else if (game.region === "galar" && (formRegion === "hisui" || formRegion === "paldea")) form = { status: "illegal", text: "Form introduced after Sword/Shield" };
    else {
      const found = catalog().encounters.some((e) => e.p === variety.slug && e.g === team.game);
      form = found ? { status: "legal", text: "Encounter data confirms this form in this game" } : { status: "unknown", text: "Form availability not confirmed by encounter data" };
    }
  }

  // Detail (learnset + abilities) from PokéAPI cache
  let detail: PokemonDetail | undefined;
  let detailError: string | undefined;
  try {
    detail = (await getPokemonDetail(variety.slug)).data;
  } catch (e) {
    detailError = (e as Error).message;
  }
  const learnset = detail ? learnsetFor(detail, team.game) : new Map();
  const learnsetAvailable = !!detail && learnset.size > 0;

  // Ability
  let ability: MemberAnalysis["ability"] = { status: "unknown", text: "No ability selected", modeled: false };
  if (m.ability) {
    const modeled = !!MODELED_ABILITIES[m.ability];
    const a = detail?.abilities.find((x) => x.slug === m.ability);
    const abRow = catalog().abilities.get(m.ability);
    if (!detail) ability = { status: "unknown", text: "Ability list unavailable (provider offline)", modeled };
    else if (!a) ability = { status: "illegal", text: "This Pokémon can't have that ability", modeled };
    else if (abRow && abRow.gen > game.gen) ability = { status: "illegal", text: "Ability introduced after this game", modeled };
    else if (a.hidden) ability = { status: "unknown", text: "Hidden Ability — availability in this game not verified", modeled };
    else ability = { status: "legal", text: "Standard ability", modeled };
  }

  // Item
  let item: Check = { status: "legal", text: "No held item" };
  if (m.item) {
    const row = catalog().items.get(m.item);
    const stone = megaStoneByItem(m.item);
    if (stone && game.key !== "y") item = { status: "illegal", text: "Mega Stones can't be used in Sword/Shield" };
    else if (stone) item = megaCheck(stone);
    else if (!row) item = { status: "unknown", text: "Item not in local item list" };
    else if (!row.gens.includes(game.gen)) item = { status: row.gens.length ? "illegal" : "unknown", text: row.gens.length ? `Not in Generation ${game.gen} per PokéAPI` : "Game availability unknown" };
    else item = { status: "legal", text: `Exists in Generation ${game.gen}; acquisition location not tracked` };
  }

  // Mega
  let mega: Check | null = null;
  if (megaVariety) {
    if (!game.hasMega) mega = { status: "illegal", text: "Mega Evolution isn't available in this game" };
    else {
      const stone = megaStoneForForm(megaVariety.slug);
      if (!stone) mega = { status: "unknown", text: "No Mega Stone data for this form in X/Y (may be ORAS-only)" };
      else if (m.item !== stone.item) mega = { status: "illegal", text: `Must hold ${catalog().items.get(stone.item)?.name ?? titleCase(stone.item)}` };
      else mega = megaCheck(stone);
    }
  }

  // Moves
  const moves = m.moves.map((mv) => {
    const row = catalog().moves.get(mv);
    const ls = learnset.get(mv);
    let check: Check;
    if (row && row.gen > game.gen) check = { status: "illegal", text: "Move introduced after this game" };
    else if (!learnsetAvailable) check = { status: "unknown", text: detail ? "No learnset data for this game" : "Learnset unavailable (provider offline)" };
    else if (ls) check = { status: "legal", text: learnMethodText(ls) };
    else check = { status: "illegal", text: "Not in this game's learnset" };
    return { move: mv, name: row?.name ?? titleCase(mv), type: row?.type, check };
  });

  const types = variety.types.length ? variety.types : detail?.types ?? [];
  const effectiveTypes = megaVariety && m.item && megaStoneForForm(megaVariety.slug)?.item === m.item ? megaVariety.types : types;

  let inSave: MemberAnalysis["inSave"] = null;
  if (save) {
    const p = getProgressMap(save.id).get(`s:${species.id}|0`);
    inSave = { seen: !!p?.seen, caught: !!p?.caught, stored: !!p?.stored };
  }

  return {
    member: m, species, label: m.nickname || varietyLabel(variety.slug), types, effectiveTypes, acquisition, availability, form,
    ability, item, mega, moves, learnsetAvailable, detailError, inSave,
  };
}

function megaCheck(stone: NonNullable<ReturnType<typeof megaStoneByItem>>): Check {
  const where = [stone.location, stone.requirement].filter(Boolean).join(" — ");
  if (stone.eventOnly) return { status: "unknown", text: `Event distribution only${where ? `: ${where}` : ""}` };
  if (stone.availableInY === false) return { status: "trade", text: `Not obtainable in Y (X only) — trade it over. ${where}` };
  if (stone.availableInY === null) return { status: "unknown", text: `Y availability unconfirmed. ${where}` };
  return { status: stone.confidence === "confirmed" ? "legal" : "unknown", text: `${where || "Location unknown"}${stone.postgame ? " (postgame)" : ""}` };
}

export async function analyzeTeam(teamId: number) {
  const team = getTeam(teamId);
  if (!team) throw new ValidationError("Team not found");
  const members = getMembers(teamId);
  const analyses = await Promise.all(members.map((m) => analyzeMember(team, m)));
  return { team, members, analyses };
}

export function toExportMembers(members: Member[]): ExportMember[] {
  return members.map((m) => ({
    pokemon: m.pokemon, nickname: m.nickname, item: m.item, ability: m.ability, level: m.level, shiny: !!m.shiny,
    gender: m.gender, nature: m.nature, evs: m.evs, ivs: m.ivs, moves: m.moves,
  }));
}

// ------------------------------------------------------------------ training checklist

export function getTasks(teamId: number): Task[] {
  return db().prepare("SELECT * FROM training_tasks WHERE team_id = ? ORDER BY member_id IS NULL, member_id, position, id").all(teamId) as unknown as Task[];
}

interface GenTask { key: string; kind: string; label: string; detail: string | null; autoDone?: boolean }

export function buildTasks(a: MemberAnalysis, game: GameKey): GenTask[] {
  const m = a.member;
  const tasks: GenTask[] = [];
  const k = (s: string) => `m${m.id}:${s}`;
  const acq = a.acquisition;
  const name = a.species.name;

  // 1. Obtain
  const describe = (list: typeof acq.acquisitions) =>
    list.slice(0, 3).map((x) => [x.locationName, x.methodLabel, x.levels, x.postgame ? "postgame" : null, ...x.requirements].filter(Boolean).join(" · ")).join(" | ");
  if (acq.status === "direct") {
    tasks.push({ key: k("obtain"), kind: "obtain", label: `Obtain ${name}`, detail: describe(acq.acquisitions), autoDone: !!a.inSave?.caught });
  } else if (acq.status === "evolution" && acq.evolutionPaths[0]) {
    const p = acq.evolutionPaths[0];
    tasks.push({ key: k("obtain"), kind: "obtain", label: `Obtain ${p.from.name} (evolves into ${name})`, detail: describe(p.fromAcquisitions), autoDone: !!a.inSave?.caught });
    for (const st of p.steps)
      tasks.push({ key: k(`evolve:${st.to.id}`), kind: "evolve", label: `Evolve ${st.from.name} → ${st.to.name}`, detail: st.text.join(" or ") + " (methods from PokéAPI; some may not apply in this game)", autoDone: st.to.id === a.species.id && !!a.inSave?.caught });
  } else if (acq.status === "breed" && acq.breedFrom) {
    tasks.push({ key: k("obtain"), kind: "obtain", label: `Breed ${name} from ${acq.breedFrom.name}`, detail: acq.notes.join(" ") || null, autoDone: !!a.inSave?.caught });
  } else if (acq.status === "version-trade") {
    tasks.push({ key: k("obtain"), kind: "obtain", label: `Trade for ${name} from ${GAMES[game].counterpartName}`, detail: "Version exclusive", autoDone: !!a.inSave?.caught });
  } else {
    tasks.push({ key: k("obtain"), kind: "obtain", label: `Obtain ${name}`, detail: `${CATEGORY_LABEL.unknown}: ${acq.notes.join(" ")}`, autoDone: !!a.inSave?.caught });
  }
  // Evolution needed even when a pre-evo is caught directly elsewhere is covered above.

  // 2. Ability / nature
  if (m.ability && a.ability.status !== "legal")
    tasks.push({ key: k(`ability:${m.ability}`), kind: "ability", label: `Get ability ${catalog().abilities.get(m.ability)?.name ?? titleCase(m.ability)}`, detail: a.ability.text });
  if (m.nature) {
    const n = NATURES[m.nature];
    const how = game === "y" ? "Synchronize lead or breeding with an Everstone" : "Synchronize lead, breeding with an Everstone, or a Mint";
    tasks.push({ key: k(`nature:${m.nature}`), kind: "nature", label: `${m.nature} nature${n.up ? ` (+${STAT_LABEL[n.up as StatKey]} −${STAT_LABEL[n.down as StatKey]})` : ""}`, detail: how });
  }

  // 3. Held item / Mega Stone
  if (m.item) {
    const itemName = catalog().items.get(m.item)?.name ?? titleCase(m.item);
    tasks.push({ key: k(`item:${m.item}`), kind: "item", label: `Get ${itemName}`, detail: a.item.text });
  }
  if (a.mega && m.mega)
    tasks.push({ key: k(`mega:${m.mega}`), kind: "mega", label: `Mega Evolve to ${varietyLabel(m.mega)}`, detail: a.mega.text });

  // 4. Moves
  for (const mv of a.moves) tasks.push({ key: k(`move:${mv.move}`), kind: "move", label: `Teach ${mv.name}`, detail: mv.check.text });

  // 5. EVs
  const evs = STATS.filter((s) => (m.evs[s] ?? 0) > 0);
  if (evs.length) {
    const how = game === "y" ? "Super Training, hordes, vitamins" : "Poké Jobs, vitamins, feathers, Power items";
    tasks.push({ key: k("evs"), kind: "evs", label: `Train EVs: ${evs.map((s) => `${m.evs[s]} ${STAT_LABEL[s]}`).join(" / ")}`, detail: how });
  }
  if (m.level) tasks.push({ key: k(`level:${m.level}`), kind: "level", label: `Reach level ${m.level}`, detail: null });
  return tasks;
}

/**
 * (Re)generate the checklist. Stable task keys mean regenerating keeps "done"
 * state and custom tasks; obsolete auto tasks are removed.
 */
export async function generateTraining(teamId: number): Promise<Task[]> {
  const { team, analyses } = await analyzeTeam(teamId);
  const generated = analyses.flatMap((a) => buildTasks(a, team.game).map((t, i) => ({ ...t, member: a.member.id, position: i })));
  tx(() => {
    const existing = new Map(getTasks(teamId).filter((t) => t.task_key).map((t) => [t.task_key!, t]));
    const keep = new Set<string>();
    for (const t of generated) {
      keep.add(t.key);
      const cur = existing.get(t.key);
      if (cur) {
        db().prepare("UPDATE training_tasks SET label = ?, detail = ?, position = ?, kind = ?, done = ? WHERE id = ?")
          .run(t.label, t.detail, t.position, t.kind, cur.done || (t.autoDone ? 1 : 0), cur.id);
      } else {
        db().prepare("INSERT INTO training_tasks (team_id, member_id, task_key, kind, label, detail, position, done) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
          .run(teamId, t.member, t.key, t.kind, t.label, t.detail, t.position, t.autoDone ? 1 : 0);
      }
    }
    for (const [key, t] of existing) if (!keep.has(key) && !t.custom) db().prepare("DELETE FROM training_tasks WHERE id = ?").run(t.id);
  });
  return getTasks(teamId);
}

export function addCustomTask(teamId: number, input: { label: string; detail?: string; member_id?: number | null }): Task {
  if (!getTeam(teamId)) throw new ValidationError("Team not found");
  const label = input.label?.trim();
  if (!label) throw new ValidationError("Task label required");
  const r = db().prepare("INSERT INTO training_tasks (team_id, member_id, kind, label, detail, custom, position) VALUES (?, ?, 'custom', ?, ?, 1, 999)")
    .run(teamId, input.member_id ?? null, label.slice(0, 200), input.detail?.slice(0, 500) ?? null);
  return db().prepare("SELECT * FROM training_tasks WHERE id = ?").get(Number(r.lastInsertRowid)) as unknown as Task;
}

export function updateTask(id: number, patch: { done?: boolean; label?: string; detail?: string | null }): Task {
  const t = db().prepare("SELECT * FROM training_tasks WHERE id = ?").get(id) as unknown as Task | undefined;
  if (!t) throw new ValidationError("Task not found");
  db().prepare("UPDATE training_tasks SET done = ?, label = ?, detail = ? WHERE id = ?").run(
    patch.done === undefined ? t.done : patch.done ? 1 : 0,
    patch.label?.trim() ? patch.label.trim().slice(0, 200) : t.label,
    patch.detail === undefined ? t.detail : patch.detail,
    id,
  );
  return db().prepare("SELECT * FROM training_tasks WHERE id = ?").get(id) as unknown as Task;
}

export function deleteTask(id: number) {
  db().prepare("DELETE FROM training_tasks WHERE id = ?").run(id);
}

export { evolutionText };
