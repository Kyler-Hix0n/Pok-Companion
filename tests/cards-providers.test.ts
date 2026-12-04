import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { freshDb, mockProviders, providersDown, clearProviders } from "./helpers";
import { upsertCard, listCollection, setProgress, searchCards, getSet, cardsForSpecies } from "@/lib/cards";
import { createSave, getProgressMap } from "@/lib/progress";
import { getPokemonDetail, getSpeciesDetail } from "@/lib/providers/pokeapi";
import { acceptWiki } from "@/lib/providers/wikipedia";
import { db } from "@/lib/db";
import { createSessionToken, verifySessionToken } from "@/lib/auth";

beforeEach(() => freshDb());
afterEach(() => clearProviders());

const charizard = (id: string, set: string, setName: string) => ({ id, localId: id.split("-")[1], name: "Charizard", image: `https://assets.tcgdex.net/en/x/${id}`, dexId: [6], set: { id: set, name: setName } });

describe("card collection", () => {
  it("distinguishes cards with the same name across sets by provider id", async () => {
    await upsertCard({ card_id: "base1-4", quantity: 1, variant: "holo" }, charizard("base1-4", "base1", "Base Set"));
    await upsertCard({ card_id: "base4-4", quantity: 2, variant: "holo" }, charizard("base4-4", "base4", "Base Set 2"));
    await upsertCard({ card_id: "base1-4", quantity: 1, variant: "holo", condition: "LP" }, charizard("base1-4", "base1", "Base Set"));
    const rows = listCollection();
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map((r) => r.card_id))).toEqual(new Set(["base1-4", "base4-4"]));
    expect(listCollection({ duplicates: true }).map((r) => r.card_id).sort()).toEqual(["base1-4", "base1-4", "base4-4"]);
    const base1 = setProgress("base1", [{ id: "base1-4", localId: "4", name: "Charizard" }, { id: "base1-58", localId: "58", name: "Pikachu" }]);
    expect(base1.ownedCount).toBe(1);
    expect(base1.owned.get("base1-4")?.quantity).toBe(2);
  });

  it("wishlist filter and upsert semantics", async () => {
    await upsertCard({ card_id: "pl4-1", quantity: 0, wishlist: true }, charizard("pl4-1", "pl4", "Arceus"));
    expect(listCollection({ wishlist: true })).toHaveLength(1);
    await upsertCard({ card_id: "pl4-1", quantity: 1 }, charizard("pl4-1", "pl4", "Arceus"));
    const r = listCollection({ wishlist: true })[0];
    expect(r.quantity).toBe(1);
    expect(r.wishlist).toBe(1);
  });

  it("never touches game-save progress", async () => {
    const s = createSave({ game: "y", name: "Y" });
    await upsertCard({ card_id: "base1-4", quantity: 5 }, charizard("base1-4", "base1", "Base Set"));
    expect(getProgressMap(s.id).size).toBe(0);
  });

  it("searches by collector number within a set and excludes TCG Pocket", async () => {
    mockProviders({
      "/series/tcgp": { sets: [{ id: "A1" }] },
      "/sets/base1": { id: "base1", name: "Base Set", cardCount: { total: 102, official: 102 }, cards: [{ id: "base1-4", localId: "4", name: "Charizard" }, { id: "base1-58", localId: "58", name: "Pikachu" }] },
      "/cards?name=charizard": [{ id: "base1-4", localId: "4", name: "Charizard" }, { id: "A1-36", localId: "036", name: "Charizard" }],
      "/cards?dexId=eq:6": [{ id: "base1-4", localId: "4", name: "Charizard" }, { id: "A1-36", localId: "036", name: "Charizard" }],
    });
    expect((await searchCards({ q: "4/102", set: "base1" })).cards.map((c) => c.id)).toEqual(["base1-4"]);
    expect((await searchCards({ q: "charizard" })).cards.map((c) => c.id)).toEqual(["base1-4"]);
    expect((await cardsForSpecies(6)).cards.map((c) => c.id)).toEqual(["base1-4"]);
    const { set } = await getSet("base1");
    expect(set.coverage).toEqual({ listed: 2, total: 102, missingImages: 2 });
  });
});

describe("provider failures", () => {
  it("serves stale cache during an outage and errors cleanly with no cache", async () => {
    mockProviders({ "/pokemon-species/25": { id: 25, flavor_text_entries: [{ language: { name: "en" }, version: { name: "y" }, flavor_text: "It stores\nelectricity." }], genera: [] } });
    const fresh = await getSpeciesDetail(25);
    expect(fresh.stale).toBe(false);
    expect(fresh.data.flavor[0]).toEqual({ version: "y", text: "It stores electricity." });
    db().prepare("UPDATE provider_cache SET fetched_at = 0").run(); // expire
    providersDown();
    const stale = await getSpeciesDetail(25);
    expect(stale.stale).toBe(true);
    expect(stale.data.flavor[0].version).toBe("y");
    await expect(getPokemonDetail("pikachu")).rejects.toThrow(/outage|failed/);
  });

  it("only accepts Wikipedia articles that clearly match", () => {
    expect(acceptWiki({ type: "standard", title: "Pikachu", description: "Pokémon species", extract: "Pikachu is a Pokémon species…", content_urls: { desktop: { page: "https://en.wikipedia.org/wiki/Pikachu" } } }, "Pikachu")).toBeTruthy();
    expect(acceptWiki({ type: "standard", title: "List of generation VI Pokémon", description: "", extract: "…" }, "Fletchling")).toBeNull();
    expect(acceptWiki({ type: "disambiguation", title: "Absol", extract: "Pokémon" }, "Absol")).toBeNull();
    expect(acceptWiki({ type: "standard", title: "Onix", description: "Rock band", extract: "Onix is a band" }, "Onix")).toBeNull();
  });
});

describe("auth tokens", () => {
  it("signs and verifies sessions with expiry", () => {
    const t = createSessionToken();
    expect(verifySessionToken(t)).toBe(true);
    expect(verifySessionToken(t.slice(0, -2) + "xx")).toBe(false);
    expect(verifySessionToken(createSessionToken(0))).toBe(false);
  });
});
