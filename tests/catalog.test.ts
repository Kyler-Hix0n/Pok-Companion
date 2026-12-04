import { describe, expect, it } from "vitest";
import { paginate } from "@/lib/http";
import { catalog, collectibleForms, dexRoster, getSpecies } from "@/lib/catalog";
import { GAMES } from "@/lib/games";
import { acquisitionReport, gameLocations } from "@/lib/acquisition";

describe("catalog pagination", () => {
  it("follows next links until exhausted", async () => {
    const pages: Record<string, any> = {
      p1: { count: 5, next: "p2", results: [{ name: "a", url: "u/1/" }, { name: "b", url: "u/2/" }] },
      p2: { count: 5, next: "p3", results: [{ name: "c", url: "u/3/" }, { name: "d", url: "u/4/" }] },
      p3: { count: 5, next: null, results: [{ name: "e", url: "u/5/" }] },
    };
    const r = await paginate("p1", async (u) => pages[u]);
    expect(r.results.map((x) => x.name)).toEqual(["a", "b", "c", "d", "e"]);
    expect(r.pages).toBe(3);
    expect(r.results.length).toBe(r.count);
  });

  it("snapshot covers the full provider species catalog", () => {
    const c = catalog();
    expect(c.meta.speciesCount).toBe(c.meta.providerSpeciesCount);
    expect(c.species.length).toBe(c.meta.providerSpeciesCount);
    expect(c.species.length).toBeGreaterThanOrEqual(1025);
    // Contiguous national numbers 1..N
    expect(c.species.every((s, i) => s.id === i + 1)).toBe(true);
    expect(getSpecies("mr-mime")?.name).toBe("Mr. Mime");
    expect(getSpecies(1025)?.slug).toBe("pecharunt");
  });

  it("regional rosters have the expected sizes", () => {
    const sizes = Object.fromEntries([...GAMES.y.dexes, ...GAMES.sword.dexes].map((d) => [d.key, dexRoster(d).length]));
    expect(sizes).toMatchObject({ "kalos-central": 153, "kalos-coastal": 153, "kalos-mountain": 151, "national-6": 721, galar: 400, "isle-of-armor": 211, "crown-tundra": 210 });
  });
});

describe("forms", () => {
  it("lists Vivillon patterns in Y but no regional forms", () => {
    const viv = collectibleForms(666, "y");
    expect(viv.length).toBeGreaterThanOrEqual(17);
    expect(viv.some((f) => f.form.slug === "vivillon-polar")).toBe(true);
    expect(collectibleForms(52, "y").some((f) => f.form.slug.includes("galar"))).toBe(false);
  });
  it("includes Galarian forms in Sword/Shield and excludes Mega/Gmax", () => {
    const meowth = collectibleForms(52, "sword").map((f) => f.form.slug);
    expect(meowth).toContain("meowth-galar");
    expect(meowth.some((s) => s.includes("gmax"))).toBe(false);
    expect(collectibleForms(6, "y").some((f) => f.form.slug.includes("mega"))).toBe(false);
  });
});

describe("acquisition", () => {
  it("flags X exclusives for a Y save", () => {
    expect(acquisitionReport(120, { game: "y" }, true).exclusiveToCounterpart).toBe(true); // Staryu
    expect(acquisitionReport(661, { game: "y" }, true).status).toBe("direct"); // Fletchling
  });
  it("respects Sword vs Shield exclusives", () => {
    expect(acquisitionReport(574, { game: "sword" }, true).exclusiveToThisVersion).toBe(true); // Gothita
    expect(acquisitionReport(574, { game: "shield" }, true).exclusiveToCounterpart).toBe(true);
  });
  it("finds Route 1 encounters in Sword and distinguishes evolutions", () => {
    const wooloo = acquisitionReport(831, { game: "sword" }, true);
    expect(wooloo.acquisitions.some((a) => a.location === "galar-route-1" && a.category === "wild")).toBe(true);
    const dubwool = acquisitionReport(832, { game: "sword" }, true);
    expect(dubwool.evolutionPaths.some((p) => p.from.slug === "wooloo")).toBe(true);
  });
  it("respects DLC ownership", () => {
    // Kubfu: Isle of Armor gift
    const locked = acquisitionReport(891, { game: "sword", dlc: { ioa: false, ct: false } }, true);
    expect(locked.requiresDlc).toBe("ioa");
    expect(locked.dlcLocked).toBe(true);
    expect(locked.acquisitions.length).toBe(0);
    const owned = acquisitionReport(891, { game: "sword", dlc: { ioa: true, ct: false } }, true);
    expect(owned.dlcLocked).toBe(false);
    expect(owned.acquisitions.length).toBeGreaterThan(0);
  });
  it("marks event-only mythicals as unknown rather than guessing", () => {
    expect(acquisitionReport(719, { game: "y" }, true).status).toBe("unknown"); // Diancie
  });
  it("lists early routes and can exclude the Wild Area", () => {
    const all = gameLocations("sword").map((l) => l.slug);
    const noWild = gameLocations("sword", { excludeWildArea: true }).map((l) => l.slug);
    expect(all).toContain("rolling-fields");
    expect(noWild).not.toContain("rolling-fields");
    expect(noWild).toEqual(expect.arrayContaining(["galar-route-1", "galar-route-2", "galar-route-3", "galar-route-4"]));
  });
});
