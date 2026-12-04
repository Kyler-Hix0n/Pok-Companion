import { json, read } from "@/lib/api";
import { cardsForSpecies, ownedByCard, searchCards } from "@/lib/cards";

export const GET = read(async (req) => {
  const u = new URL(req.url).searchParams;
  const dex = Number(u.get("dex"));
  const r = dex ? await cardsForSpecies(dex) : await searchCards({ q: u.get("q") ?? "", set: u.get("set") ?? undefined });
  const owned = ownedByCard(r.cards.map((c) => c.id));
  return json({ ...r, cards: r.cards.map((c) => ({ ...c, owned: owned.get(c.id) ?? null })) });
});
