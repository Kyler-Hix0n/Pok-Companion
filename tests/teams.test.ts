import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { freshDb, fakePokemon, mockProviders, clearProviders, providersDown } from "./helpers";
import { createSave, updateProgress } from "@/lib/progress";
import { addMember, analyzeTeam, createTeam, generateTraining, getMembers, getTasks, listTeams, removeMember, updateMember, updateTask, addCustomTask, toExportMembers } from "@/lib/teams";
import { toShowdown, showdownSpecies } from "@/lib/showdown";
import { teamDefense } from "@/lib/typechart";

beforeEach(() => {
  freshDb();
  mockProviders({
    "/pokemon/charizard": fakePokemon("charizard", { moves: ["flamethrower", "air-slash", "roost"] }),
    "/pokemon/wooloo": fakePokemon("wooloo", { abilities: [["fluffy", false], ["run-away", false], ["bulletproof", true]], moves: ["tackle", "growl"] }),
    "/pokemon/dubwool": fakePokemon("dubwool", { abilities: [["fluffy", false]], moves: ["tackle"] }),
    "/pokemon/talonflame": fakePokemon("talonflame", { abilities: [["flame-body", false], ["gale-wings", true]], moves: ["tackle"] }),
    "/pokemon/fletchling": fakePokemon("fletchling", { abilities: [["big-pecks", false], ["gale-wings", true]], moves: ["tackle"] }),
  });
});
afterEach(() => clearProviders());

describe("team persistence", () => {
  it("stores up to six members with full build data", () => {
    const t = createTeam({ name: "Kalos", game: "y" });
    const m = addMember(t.id, { pokemon: "charizard" });
    updateMember(m.id, { ability: "blaze", item: "charizardite-y", mega: "charizard-mega-y", nature: "Timid", evs: { spa: 252, spe: 252, hp: 4 }, ivs: { atk: 0 }, moves: ["flamethrower", "air-slash", "roost"], notes: "Ace" });
    for (let i = 0; i < 5; i++) addMember(t.id, { pokemon: "fletchling" });
    expect(() => addMember(t.id, { pokemon: "fletchling" })).toThrow(/six/);
    const saved = getMembers(t.id)[0];
    expect(saved).toMatchObject({ pokemon: "charizard", mega: "charizard-mega-y", nature: "Timid", notes: "Ace" });
    expect(saved.evs).toEqual({ hp: 4, spa: 252, spe: 252 });
    expect(saved.moves).toHaveLength(3);
    expect(() => updateMember(m.id, { moves: ["a", "b", "c", "d", "e"] })).toThrow();
    expect(() => updateMember(m.id, { evs: { hp: 252, atk: 252, def: 252 } })).toThrow(/510/);
    removeMember(getMembers(t.id)[1].id);
    expect(getMembers(t.id).map((x) => x.slot)).toEqual([0, 1, 2, 3, 4]);
    expect(listTeams()[0].members).toHaveLength(5);
  });

  it("rejects linking a save from another game", () => {
    const s = createSave({ game: "sword", name: "S" });
    expect(() => createTeam({ name: "x", game: "y", save_id: s.id })).toThrow(/same game/);
  });
});

describe("legality & analysis", () => {
  it("checks Mega Stone, learnset and save status for Y", async () => {
    const save = createSave({ game: "y", name: "Y" });
    updateProgress(save.id, "s:6", false, { stored: true });
    const t = createTeam({ name: "Kalos", game: "y", save_id: save.id });
    const m = addMember(t.id, { pokemon: "charizard" });
    updateMember(m.id, { mega: "charizard-mega-y", item: "leftovers", moves: ["flamethrower", "surf"] });
    let { analyses } = await analyzeTeam(t.id);
    expect(analyses[0].mega?.status).toBe("illegal"); // must hold Charizardite Y
    expect(analyses[0].moves.find((x) => x.move === "flamethrower")?.check.status).toBe("legal");
    expect(analyses[0].moves.find((x) => x.move === "surf")?.check.status).toBe("illegal");
    expect(analyses[0].inSave).toEqual({ seen: true, caught: true, stored: true });
    updateMember(m.id, { item: "charizardite-y" });
    ({ analyses } = await analyzeTeam(t.id));
    expect(analyses[0].mega?.status).not.toBe("illegal");
    expect(analyses[0].effectiveTypes).toEqual(["fire", "flying"]);
  });

  it("marks hidden abilities and Galarian forms in Y appropriately", async () => {
    const t = createTeam({ name: "Y", game: "y" });
    const m = addMember(t.id, { pokemon: "fletchling" });
    updateMember(m.id, { ability: "gale-wings" });
    const g = addMember(t.id, { pokemon: "meowth-galar" });
    const { analyses } = await analyzeTeam(t.id);
    expect(analyses[0].ability.status).toBe("unknown");
    expect(analyses[1].form.status).toBe("illegal");
    expect(g.pokemon).toBe("meowth-galar");
  });

  it("reports unknown legality when the provider is down (no cache)", async () => {
    providersDown();
    const t = createTeam({ name: "S", game: "sword" });
    const m = addMember(t.id, { pokemon: "corviknight" });
    updateMember(m.id, { moves: ["brave-bird"] });
    const { analyses } = await analyzeTeam(t.id);
    expect(analyses[0].moves[0].check.status).toBe("unknown");
    expect(analyses[0].detailError).toBeTruthy();
  });

  it("models only accurate ability effects in type analysis", () => {
    const rows = teamDefense([{ label: "Rotom-Wash", types: ["electric", "water"], ability: "levitate" }, { label: "Wooloo", types: ["normal"], ability: "fluffy" }]);
    expect(rows.find((r) => r.type === "ground")!.perMember[0].mult).toBe(0);
    expect(rows.find((r) => r.type === "grass")!.perMember[0].mult).toBe(2);
    expect(rows.find((r) => r.type === "fighting")!.perMember[1].mult).toBe(2); // Fluffy not modeled
  });
});

describe("training checklist", () => {
  it("generates tasks, preserves check-offs on regeneration and keeps custom tasks", async () => {
    const save = createSave({ game: "y", name: "Y" });
    const t = createTeam({ name: "Kalos", game: "y", save_id: save.id });
    const m = addMember(t.id, { pokemon: "talonflame" }); // evolution-only in Y
    updateMember(m.id, { nature: "Impish", evs: { hp: 252, def: 252 }, moves: ["tackle"], item: "leftovers", level: 50 });
    let tasks = await generateTraining(t.id);
    const kinds = tasks.map((x) => x.kind);
    expect(kinds).toEqual(expect.arrayContaining(["obtain", "evolve", "nature", "item", "move", "evs", "level"]));
    const obtain = tasks.find((x) => x.kind === "obtain")!;
    // Best route: Fletchling on early routes beats Fletchinder (postgame Friend Safari only).
    expect(obtain.label).toMatch(/Fletchling/);
    expect(obtain.detail).toMatch(/^Route 2/);
    expect(tasks.filter((x) => x.kind === "evolve").map((x) => x.label)).toEqual(["Evolve Fletchling → Fletchinder", "Evolve Fletchinder → Talonflame"]);
    expect(obtain.detail).toMatch(/Route|Lv\./);
    updateTask(obtain.id, { done: true });
    addCustomTask(t.id, { label: "Catch a shiny", member_id: m.id });
    tasks = await generateTraining(t.id);
    expect(tasks.find((x) => x.kind === "obtain")!.done).toBe(1);
    expect(tasks.filter((x) => x.kind === "obtain")).toHaveLength(1);
    expect(tasks.some((x) => x.custom && x.label === "Catch a shiny")).toBe(true);
    updateMember(m.id, { moves: [] });
    tasks = await generateTraining(t.id);
    expect(tasks.some((x) => x.kind === "move")).toBe(false);
    expect(getTasks(t.id).length).toBe(tasks.length);
  });
});

describe("Showdown export", () => {
  it("uses Showdown form names", () => {
    expect(showdownSpecies("meowstic-female")).toBe("Meowstic-F");
    expect(showdownSpecies("darmanitan-galar-standard")).toBe("Darmanitan-Galar");
    expect(showdownSpecies("mr-mime")).toBe("Mr. Mime");
    expect(showdownSpecies("rotom-wash")).toBe("Rotom-Wash");
    expect(showdownSpecies("toxtricity-low-key")).toBe("Toxtricity-Low-Key");
    expect(showdownSpecies("nidoran-f")).toBe("Nidoran-F");
    expect(showdownSpecies("meowth-galar")).toBe("Meowth-Galar");
  });
  it("exports a full set", () => {
    const t = createTeam({ name: "Y", game: "y" });
    const m = addMember(t.id, { pokemon: "charizard" });
    updateMember(m.id, { mega: "charizard-mega-y", item: "charizardite-y", ability: "blaze", nature: "Timid", evs: { spa: 252, spe: 252, hp: 4 }, ivs: { atk: 0 }, moves: ["flamethrower", "air-slash"] });
    const text = toShowdown(toExportMembers(getMembers(t.id)));
    expect(text).toBe(["Charizard @ Charizardite Y", "Ability: Blaze", "EVs: 4 HP / 252 SpA / 252 Spe", "Timid Nature", "IVs: 0 Atk", "- Flamethrower", "- Air Slash"].join("\n"));
  });
});
