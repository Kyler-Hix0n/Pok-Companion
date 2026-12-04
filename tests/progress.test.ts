import { beforeEach, describe, expect, it } from "vitest";
import { freshDb } from "./helpers";
import { createSave, getActiveSave, getProgress, saveSummary, setActiveSave, updateProgress, updateSave, deleteSave, listSaves } from "@/lib/progress";
import { livingDexView, catchNext, tradeList } from "@/lib/dexview";
import { setUnlocked } from "@/lib/progress";

beforeEach(() => freshDb());

describe("saves", () => {
  it("creates multiple named saves per game and tracks the active save", () => {
    const a = createSave({ game: "y", name: "Run A" });
    const b = createSave({ game: "y", name: "Run B" });
    const c = createSave({ game: "sword", name: "Sword", dlc_ioa: true });
    expect(listSaves()).toHaveLength(3);
    expect(getActiveSave()?.id).toBe(a.id); // first save becomes active
    setActiveSave(c.id);
    expect(getActiveSave()?.id).toBe(c.id);
    expect(c.dlc_ioa).toBe(1);
    expect(b.dlc_ioa).toBe(0);
    expect(() => createSave({ game: "red", name: "x" })).toThrow();
    deleteSave(c.id);
    expect(getActiveSave()?.id).not.toBe(c.id);
  });

  it("ignores DLC flags for Pokémon Y", () => {
    const y = createSave({ game: "y", name: "Y", dlc_ioa: true, dlc_ct: true });
    expect(y.dlc_ioa).toBe(0);
    expect(updateSave(y.id, { dlc_ct: true }).dlc_ct).toBe(0);
  });
});

describe("progress", () => {
  it("keeps progress isolated between saves", () => {
    const a = createSave({ game: "sword", name: "A" });
    const b = createSave({ game: "sword", name: "B" });
    updateProgress(a.id, "s:831", false, { stored: true });
    expect(getProgress(a.id, "s:831")?.stored).toBe(1);
    expect(getProgress(b.id, "s:831")).toBeUndefined();
  });

  it("enforces stored ⇒ caught ⇒ seen, and unstoring keeps caught", () => {
    const s = createSave({ game: "y", name: "Y" });
    let p = updateProgress(s.id, "s:661", false, { stored: true, box: "Box 2", slot: "14" });
    expect([p.seen, p.caught, p.stored]).toEqual([1, 1, 1]);
    p = updateProgress(s.id, "s:661", false, { stored: false });
    expect([p.seen, p.caught, p.stored]).toEqual([1, 1, 0]);
    expect(p.box).toBe("Box 2");
    p = updateProgress(s.id, "s:661", false, { stored: true });
    p = updateProgress(s.id, "s:661", false, { caught: false });
    expect([p.seen, p.caught, p.stored]).toEqual([1, 0, 0]);
    p = updateProgress(s.id, "s:661", false, { seen: false });
    expect([p.seen, p.caught, p.stored]).toEqual([0, 0, 0]);
    expect(() => updateProgress(s.id, "bogus", false, { seen: true })).toThrow();
  });

  it("computes regional completion from the roster only (forms & shinies excluded)", () => {
    const s = createSave({ game: "y", name: "Y" });
    updateProgress(s.id, "s:650", false, { stored: true }); // Chespin – Central #1
    updateProgress(s.id, "s:661", false, { caught: true }); // Fletchling – Central
    updateProgress(s.id, "s:650", true, { stored: true }); // shiny Chespin
    updateProgress(s.id, "f:vivillon-polar", false, { stored: true }); // form
    const central = saveSummary(s).find((d) => d.dex.key === "kalos-central")!.stats;
    expect(central.total).toBe(153);
    expect(central.caught).toBe(2);
    expect(central.stored).toBe(1);
    expect(central.pctCaught).toBeCloseTo((2 / 153) * 100, 0);
    const view = livingDexView(s, "kalos-central");
    expect(view.optional.shinyStored).toBe(1);
    const coastal = saveSummary(s).find((d) => d.dex.key === "kalos-coastal")!.stats;
    expect(coastal.total).toBe(153);
    expect(coastal.caught).toBe(0);
  });

  it("hides DLC dexes the save doesn't own", () => {
    const s = createSave({ game: "shield", name: "No DLC" });
    const dexes = saveSummary(s).map((d) => [d.dex.key, d.dex.locked]);
    expect(dexes).toEqual([["galar", false], ["isle-of-armor", true], ["crown-tundra", true]]);
  });

  it("filters missing entries", () => {
    const s = createSave({ game: "sword", name: "S" });
    updateProgress(s.id, "s:810", false, { caught: true }); // Grookey
    const missing = livingDexView(s, "galar", "base", "missing");
    expect(missing.rows.some((r) => r.speciesId === 810)).toBe(false);
    expect(missing.rows.length).toBe(399);
  });
});

describe("catch next & trade list", () => {
  it("Catchable Now only returns direct encounters in unlocked areas", () => {
    const s = createSave({ game: "sword", name: "S" });
    setUnlocked(s.id, ["galar-route-1"], true);
    const r = catchNext(s, { catchableNow: true });
    const slugs = r.items.map((i) => i.slug);
    expect(slugs).toEqual(expect.arrayContaining(["wooloo", "skwovet", "rookidee"]));
    expect(r.items.every((i) => i.acquisitions.some((a) => a.location === "galar-route-1"))).toBe(true);
    expect(slugs).not.toContain("dubwool");
  });

  it("filters to Routes 1–4 and excludes the Wild Area", () => {
    const s = createSave({ game: "shield", name: "S" });
    const r = catchNext(s, { earlyRoutes: true, excludeWildArea: true });
    expect(r.items.length).toBeGreaterThan(10);
    for (const i of r.items) for (const a of i.acquisitions) expect(a.location).toMatch(/^galar-route-[1-4]$/);
  });

  it("filters Kalos encounters by method (surfing)", () => {
    const s = createSave({ game: "y", name: "Y" });
    const r = catchNext(s, { method: "surf" });
    expect(r.items.length).toBeGreaterThan(0);
    expect(r.items.every((i) => i.acquisitions.every((a) => a.method === "surf"))).toBe(true);
  });

  it("trade list shows missing exclusives and marked duplicates", () => {
    const s = createSave({ game: "y", name: "Y" });
    updateProgress(s.id, "s:661", false, { caught: true, trade_count: 2 });
    const t = tradeList(s);
    expect(t.some((r) => r.kind === "need" && r.slug === "staryu")).toBe(true);
    expect(t.find((r) => r.kind === "offer" && r.slug === "fletchling")?.quantity).toBe(2);
    updateProgress(s.id, "s:120", false, { caught: true });
    expect(tradeList(s).some((r) => r.kind === "need" && r.slug === "staryu")).toBe(false);
  });
});
