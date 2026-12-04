import { db, tx } from "./db";
import { createSave, bulkUpdate, setUnlocked, setActiveSave, listSaves } from "./progress";
import { addMember, createTeam, generateTraining, updateMember } from "./teams";
import { upsertCard, type CardDetail } from "./cards";
import { setShareConfig } from "./sheets/sync";
import { dexRoster } from "./catalog";
import { GAMES } from "./games";

// Demo data so every section is explorable without Google credentials.
// Card metadata is embedded (verified against TCGdex) so seeding works offline.

const DEMO_CARDS: CardDetail[] = [
  { id: "base1-4", localId: "4", name: "Charizard", image: "https://assets.tcgdex.net/en/base/base1/4", rarity: "Rare", dexId: [6], set: { id: "base1", name: "Base Set" } },
  { id: "base4-4", localId: "4", name: "Charizard", image: "https://assets.tcgdex.net/en/base/base4/4", dexId: [6], set: { id: "base4", name: "Base Set 2" } },
  { id: "pl4-1", localId: "1", name: "Charizard", image: "https://assets.tcgdex.net/en/pl/pl4/1", dexId: [6], set: { id: "pl4", name: "Arceus" } },
  { id: "base1-58", localId: "58", name: "Pikachu", image: "https://assets.tcgdex.net/en/base/base1/58", dexId: [25], set: { id: "base1", name: "Base Set" } },
  { id: "swsh3-136", localId: "136", name: "Furret", image: "https://assets.tcgdex.net/en/swsh/swsh3/136", rarity: "Uncommon", dexId: [162], set: { id: "swsh3", name: "Darkness Ablaze" } },
];

export async function seedDemo(opts: { force?: boolean; skipTraining?: boolean } = {}) {
  if (listSaves().length && !opts.force) return { skipped: true };
  if (opts.force) {
    tx(() => {
      for (const t of ["training_tasks", "team_members", "teams", "progress", "unlocked_areas", "saves", "card_collection", "sync_runs"]) db().exec(`DELETE FROM ${t}`);
      db().exec("DELETE FROM settings WHERE key IN ('activeSaveId','sheets.config','sheets.mockState')");
    });
  }

  // --- Pokémon Y
  const y = createSave({ game: "y", name: "Kalos Adventure" });
  const central = dexRoster(GAMES.y.dexes[0]);
  bulkUpdate(y.id, [
    ...central.slice(0, 30).map((e) => ({ entry: `s:${e.species.id}`, patch: { stored: true, box: "Box 1" } })),
    ...central.slice(30, 45).map((e) => ({ entry: `s:${e.species.id}`, patch: { caught: true } })),
    ...central.slice(45, 60).map((e) => ({ entry: `s:${e.species.id}`, patch: { seen: true } })),
    { entry: "s:661", patch: { stored: true, trade_count: 2, notes: "Spare Fletchling" } }, // Fletchling duplicate
    { entry: "f:vivillon-meadow", patch: { stored: true } },
    { entry: "s:25", shiny: true, patch: { caught: true, notes: "Shiny from Santalune Forest" } },
  ]);
  setUnlocked(y.id, ["vaniville-town", "aquacorde-town", "kalos-route-1", "kalos-route-2", "kalos-route-3", "santalune-forest", "santalune-city", "kalos-route-4", "kalos-route-22", "lumiose-city"], true);

  // --- Pokémon Sword (both DLC)
  const sw = createSave({ game: "sword", name: "Sword Champion Run", dlc_ioa: true, dlc_ct: true });
  const galar = dexRoster(GAMES.sword.dexes[0]);
  bulkUpdate(sw.id, [
    ...galar.slice(0, 25).map((e) => ({ entry: `s:${e.species.id}`, patch: { stored: true } })),
    ...galar.slice(25, 40).map((e) => ({ entry: `s:${e.species.id}`, patch: { seen: true } })),
    { entry: "s:831", patch: { stored: true, trade_count: 3, notes: "Extra Wooloo" } },
  ]);
  setUnlocked(sw.id, ["galar-route-1", "galar-route-2", "slumbering-weald"], true);

  // --- Pokémon Shield (no DLC)
  const sh = createSave({ game: "shield", name: "Shield Living Dex" });
  bulkUpdate(sh.id, galar.slice(0, 10).map((e) => ({ entry: `s:${e.species.id}`, patch: { stored: true } })));
  setUnlocked(sh.id, ["galar-route-1"], true);
  setActiveSave(y.id);

  // --- Teams
  const ty = createTeam({ name: "Kalos Story Team", game: "y", save_id: y.id });
  const m1 = addMember(ty.id, { pokemon: "charizard" });
  updateMember(m1.id, { mega: "charizard-mega-y", item: "charizardite-y", ability: "blaze", nature: "Timid", evs: { spa: 252, spe: 252, hp: 4 }, moves: ["flamethrower", "air-slash", "solar-beam", "roost"] });
  const m2 = addMember(ty.id, { pokemon: "talonflame" });
  updateMember(m2.id, { ability: "gale-wings", nature: "Jolly", evs: { atk: 252, spe: 252 }, moves: ["brave-bird", "flare-blitz", "u-turn", "roost"] });
  const m3 = addMember(ty.id, { pokemon: "meowstic-female" });
  updateMember(m3.id, { nature: "Modest", moves: ["psychic", "shadow-ball"] });

  const tsw = createTeam({ name: "Galar Gym Challenge", game: "sword", save_id: sw.id });
  const s1 = addMember(tsw.id, { pokemon: "corviknight" });
  updateMember(s1.id, { ability: "pressure", item: "leftovers", nature: "Impish", moves: ["brave-bird", "iron-head", "bulk-up", "roost"] });
  const s2 = addMember(tsw.id, { pokemon: "toxtricity-low-key" });
  updateMember(s2.id, { ability: "punk-rock", nature: "Modest", moves: ["overdrive", "boomburst"] });
  const s3 = addMember(tsw.id, { pokemon: "rotom-wash" });
  updateMember(s3.id, { ability: "levitate", moves: ["hydro-pump", "volt-switch"] });

  const tsh = createTeam({ name: "Shield Early Routes", game: "shield", save_id: sh.id });
  const h1 = addMember(tsh.id, { pokemon: "wooloo" });
  updateMember(h1.id, { moves: ["tackle", "growl"] });

  if (!opts.skipTraining) {
    for (const t of [ty, tsw, tsh]) {
      try {
        await generateTraining(t.id);
      } catch (e) {
        console.warn(`Training generation for ${t.name} skipped: ${(e as Error).message}`);
      }
    }
  }

  // --- Cards (duplicate names across sets on purpose)
  await upsertCard({ card_id: "base1-4", variant: "holo", condition: "LP", quantity: 1, binder: "Vintage" }, DEMO_CARDS[0]);
  await upsertCard({ card_id: "base4-4", variant: "holo", condition: "NM", quantity: 2, binder: "Vintage" }, DEMO_CARDS[1]);
  await upsertCard({ card_id: "pl4-1", quantity: 0, wishlist: true }, DEMO_CARDS[2]);
  await upsertCard({ card_id: "base1-58", variant: "normal", condition: "NM", quantity: 3, binder: "Vintage" }, DEMO_CARDS[3]);
  await upsertCard({ card_id: "swsh3-136", variant: "reverse", condition: "NM", quantity: 1, binder: "Modern" }, DEMO_CARDS[4]);

  setShareConfig({ saveIds: [y.id, sw.id], teamIds: [ty.id, tsw.id], tabs: ["dex", "training", "trade"] });
  return { skipped: false, saves: [y.id, sw.id, sh.id], teams: [ty.id, tsw.id, tsh.id] };
}
