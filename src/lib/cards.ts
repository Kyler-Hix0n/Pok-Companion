import { db } from "./db";
import { cachedJson } from "./providers/cache";
import { ValidationError } from "./progress";

// Physical TCG collection. Completely separate from game saves: nothing here
// reads or writes progress/saves tables.

export const TCGDEX = process.env.TCGDEX_BASE ?? "https://api.tcgdex.net/v2/en";
const DAY = 86400_000;

export interface CardBrief { id: string; localId: string; name: string; image?: string }
export interface SetBrief { id: string; name: string; logo?: string; symbol?: string; cardCount: { total: number; official: number }; serie?: string; releaseDate?: string }
export interface SetDetail extends SetBrief { cards: CardBrief[]; coverage: { listed: number; total: number; missingImages: number } }
export interface CardDetail {
  id: string; localId: string; name: string; image?: string; rarity?: string; category?: string; illustrator?: string;
  hp?: number; types?: string[]; dexId?: number[]; stage?: string;
  set: { id: string; name: string; cardCount?: { total: number; official: number } };
  variants?: Record<string, boolean>;
}

export const cardImage = (image: string | undefined, quality: "low" | "high" = "low") => (image ? `${image}/${quality}.webp` : null);

async function excludedSetIds(): Promise<Set<string>> {
  // TCG Pocket (digital) sets are not physical cards.
  try {
    const r = await cachedJson<any>(`${TCGDEX}/series/tcgp`, { provider: "TCGdex", ttlMs: 7 * DAY });
    return new Set((r.data.sets ?? []).map((s: any) => s.id));
  } catch {
    return new Set();
  }
}
const isPocketId = (cardOrSetId: string, excluded: Set<string>) => excluded.has(cardOrSetId) || excluded.has(cardOrSetId.replace(/-[^-]+$/, ""));

export async function listSets(): Promise<{ sets: SetBrief[]; stale: boolean }> {
  const r = await cachedJson<SetBrief[]>(`${TCGDEX}/sets`, { provider: "TCGdex", ttlMs: DAY });
  const ex = await excludedSetIds();
  return { sets: r.data.filter((s) => !ex.has(s.id)), stale: r.stale };
}

export async function getSet(id: string): Promise<{ set: SetDetail; stale: boolean }> {
  if (!/^[A-Za-z0-9.\-_]+$/.test(id)) throw new ValidationError("Invalid set id");
  const r = await cachedJson<any>(`${TCGDEX}/sets/${encodeURIComponent(id)}`, { provider: "TCGdex", ttlMs: DAY });
  const d = r.data;
  const cards: CardBrief[] = d.cards ?? [];
  return {
    stale: r.stale,
    set: {
      id: d.id, name: d.name, logo: d.logo, symbol: d.symbol, cardCount: d.cardCount, serie: d.serie?.name, releaseDate: d.releaseDate, cards,
      coverage: { listed: cards.length, total: d.cardCount?.total ?? cards.length, missingImages: cards.filter((c) => !c.image).length },
    },
  };
}

export async function getCard(id: string): Promise<{ card: CardDetail; stale: boolean }> {
  if (!/^[A-Za-z0-9.\-_]+$/.test(id)) throw new ValidationError("Invalid card id");
  const r = await cachedJson<CardDetail>(`${TCGDEX}/cards/${encodeURIComponent(id)}`, {
    provider: "TCGdex", ttlMs: 7 * DAY,
    transform: (d: any) => ({
      id: d.id, localId: d.localId, name: d.name, image: d.image, rarity: d.rarity, category: d.category, illustrator: d.illustrator,
      hp: d.hp, types: d.types, dexId: d.dexId, stage: d.stage, set: { id: d.set.id, name: d.set.name, cardCount: d.set.cardCount }, variants: d.variants,
    }),
  });
  return { card: r.data, stale: r.stale };
}

/**
 * Search by name and/or collector number, optionally within one set.
 * Accepts "charizard", "4/102", "#4", "charizard 4".
 */
export async function searchCards(input: { q?: string; set?: string }): Promise<{ cards: CardBrief[]; stale: boolean }> {
  let q = (input.q ?? "").trim();
  let number: string | undefined;
  const num = /(?:^|\s)#?(\d+[a-z]?)(?:\/\d+)?$/i.exec(q);
  if (num) {
    number = num[1];
    q = q.slice(0, num.index).trim();
  }
  const ex = await excludedSetIds();
  if (input.set) {
    const { set, stale } = await getSet(input.set);
    const ql = q.toLowerCase();
    const cards = set.cards.filter((c) => (!ql || c.name.toLowerCase().includes(ql)) && (!number || c.localId.replace(/^0+/, "") === number.replace(/^0+/, "")));
    return { cards, stale };
  }
  if (!q && !number) return { cards: [], stale: false };
  const params = new URLSearchParams();
  if (q) params.set("name", q);
  if (number) params.set("localId", number);
  params.set("pagination:itemsPerPage", "120");
  const r = await cachedJson<CardBrief[]>(`${TCGDEX}/cards?${params}`, { provider: "TCGdex", ttlMs: DAY });
  return { cards: r.data.filter((c) => !isPocketId(c.id, ex)), stale: r.stale };
}

/** Cards depicting a National Dex species (TCGdex dexId field — a reliable species match). */
export async function cardsForSpecies(dexId: number): Promise<{ cards: CardBrief[]; stale: boolean }> {
  const r = await cachedJson<CardBrief[]>(`${TCGDEX}/cards?dexId=eq:${dexId}&pagination:itemsPerPage=250`, { provider: "TCGdex", ttlMs: 7 * DAY });
  const ex = await excludedSetIds();
  return { cards: r.data.filter((c) => !isPocketId(c.id, ex)), stale: r.stale };
}

// ------------------------------------------------------------------ collection

export const CONDITIONS = ["M", "NM", "LP", "MP", "HP", "DMG"] as const;
export const VARIANTS = ["normal", "reverse", "holo", "firstEdition", "wPromo"] as const;
export const VARIANT_LABEL: Record<string, string> = { normal: "Normal", reverse: "Reverse Holo", holo: "Holo", firstEdition: "1st Edition", wPromo: "W Promo" };

export interface OwnedCard {
  id: number; card_id: string; variant: string; condition: string; quantity: number; wishlist: number; binder: string | null; notes: string | null;
  card_name: string; set_id: string; set_name: string | null; local_id: string | null; image: string | null; dex_ids: string; updated_at: string;
}

export function listCollection(f: { wishlist?: boolean; duplicates?: boolean; set?: string; q?: string; binder?: string } = {}): OwnedCard[] {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (f.wishlist) where.push("wishlist = 1");
  if (f.set) { where.push("set_id = ?"); args.push(f.set); }
  if (f.binder) { where.push("binder = ?"); args.push(f.binder); }
  if (f.q) { where.push("(card_name LIKE ? OR set_name LIKE ? OR local_id = ?)"); args.push(`%${f.q}%`, `%${f.q}%`, f.q); }
  let rows = db().prepare(`SELECT * FROM card_collection ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY set_name, CAST(local_id AS INTEGER), local_id`).all(...args) as unknown as OwnedCard[];
  if (f.duplicates) {
    const totals = new Map<string, number>();
    for (const r of rows) totals.set(r.card_id, (totals.get(r.card_id) ?? 0) + r.quantity);
    rows = rows.filter((r) => (totals.get(r.card_id) ?? 0) > 1);
  }
  return rows;
}

export function ownedByCard(cardIds: string[]): Map<string, { quantity: number; wishlist: boolean }> {
  const out = new Map<string, { quantity: number; wishlist: boolean }>();
  if (!cardIds.length) return out;
  const rows = db().prepare(`SELECT card_id, SUM(quantity) AS q, MAX(wishlist) AS w FROM card_collection WHERE card_id IN (${cardIds.map(() => "?").join(",")}) GROUP BY card_id`).all(...cardIds) as { card_id: string; q: number; w: number }[];
  for (const r of rows) out.set(r.card_id, { quantity: r.q, wishlist: !!r.w });
  return out;
}

export function setProgress(setId: string, cards: CardBrief[]) {
  const owned = ownedByCard(cards.map((c) => c.id));
  const ownedCount = cards.filter((c) => (owned.get(c.id)?.quantity ?? 0) > 0).length;
  return { owned, ownedCount, total: cards.length, pct: cards.length ? Math.round((ownedCount / cards.length) * 1000) / 10 : 0 };
}

export interface UpsertCardInput {
  card_id: string; variant?: string; condition?: string; quantity?: number; wishlist?: boolean; binder?: string | null; notes?: string | null;
}

/** Add/update an owned row keyed by (card, variant, condition). Card metadata comes from the provider (or cache). */
export async function upsertCard(input: UpsertCardInput, meta?: CardDetail): Promise<OwnedCard> {
  const variant = input.variant ?? "normal";
  const condition = input.condition ?? "NM";
  if (!VARIANTS.includes(variant as any)) throw new ValidationError("Unknown variant");
  if (!CONDITIONS.includes(condition as any)) throw new ValidationError("Unknown condition");
  const card = meta ?? (await getCard(input.card_id)).card;
  const cur = db().prepare("SELECT * FROM card_collection WHERE card_id = ? AND variant = ? AND condition = ?").get(card.id, variant, condition) as unknown as OwnedCard | undefined;
  const quantity = Math.max(0, Math.min(999, Math.floor(input.quantity ?? cur?.quantity ?? 1)));
  const wishlist = input.wishlist === undefined ? cur?.wishlist ?? 0 : input.wishlist ? 1 : 0;
  const binder = input.binder === undefined ? cur?.binder ?? null : input.binder?.trim().slice(0, 60) || null;
  const notes = input.notes === undefined ? cur?.notes ?? null : input.notes?.trim().slice(0, 500) || null;
  db().prepare(
    `INSERT INTO card_collection (card_id, variant, condition, quantity, wishlist, binder, notes, card_name, set_id, set_name, local_id, image, dex_ids)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(card_id, variant, condition) DO UPDATE SET quantity=excluded.quantity, wishlist=excluded.wishlist, binder=excluded.binder,
       notes=excluded.notes, card_name=excluded.card_name, set_name=excluded.set_name, image=excluded.image, dex_ids=excluded.dex_ids, updated_at=datetime('now')`,
  ).run(card.id, variant, condition, quantity, wishlist, binder, notes, card.name, card.set.id, card.set.name, card.localId, card.image ?? null, JSON.stringify(card.dexId ?? []));
  return db().prepare("SELECT * FROM card_collection WHERE card_id = ? AND variant = ? AND condition = ?").get(card.id, variant, condition) as unknown as OwnedCard;
}

export function updateOwned(id: number, patch: { quantity?: number; wishlist?: boolean; binder?: string | null; notes?: string | null }) {
  const cur = db().prepare("SELECT * FROM card_collection WHERE id = ?").get(id) as unknown as OwnedCard | undefined;
  if (!cur) throw new ValidationError("Card not in collection");
  db().prepare("UPDATE card_collection SET quantity = ?, wishlist = ?, binder = ?, notes = ?, updated_at = datetime('now') WHERE id = ?").run(
    patch.quantity === undefined ? cur.quantity : Math.max(0, Math.min(999, Math.floor(patch.quantity))),
    patch.wishlist === undefined ? cur.wishlist : patch.wishlist ? 1 : 0,
    patch.binder === undefined ? cur.binder : patch.binder?.trim() || null,
    patch.notes === undefined ? cur.notes : patch.notes?.trim() || null,
    id,
  );
  return db().prepare("SELECT * FROM card_collection WHERE id = ?").get(id) as unknown as OwnedCard;
}

export function deleteOwned(id: number) {
  db().prepare("DELETE FROM card_collection WHERE id = ?").run(id);
}

export function collectionStats() {
  return db().prepare("SELECT COUNT(DISTINCT card_id) AS unique_cards, COALESCE(SUM(quantity),0) AS total, COALESCE(SUM(wishlist),0) AS wishlist, COUNT(DISTINCT set_id) AS sets FROM card_collection").get() as {
    unique_cards: number; total: number; wishlist: number; sets: number;
  };
}

export function binders(): string[] {
  return (db().prepare("SELECT DISTINCT binder FROM card_collection WHERE binder IS NOT NULL ORDER BY binder").all() as { binder: string }[]).map((r) => r.binder);
}
