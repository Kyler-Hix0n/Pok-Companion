import Link from "next/link";
import { pageContext, first } from "@/lib/session";
import { binders, cardImage, cardsForSpecies, collectionStats, getCard, listCollection, listSets, ownedByCard, searchCards, VARIANT_LABEL, type CardBrief } from "@/lib/cards";
import { getSpecies } from "@/lib/catalog";
import { PokemonImg } from "@/components/PokemonImg";
import { StaleNotice } from "@/components/ui";
import { AddCardForm, OwnedRowControls } from "./CardsClient";

export const dynamic = "force-dynamic";

const TABS = [["search", "Search"], ["collection", "Collection"], ["sets", "Sets"]] as const;

export default async function CardsPage({ searchParams }: PageProps<"/cards">) {
  const sp = await searchParams;
  const ctx = await pageContext();
  const view = first(sp.view) ?? (first(sp.q) || first(sp.dex) || first(sp.card) || first(sp.set) ? "search" : "collection");
  const stats = collectionStats();

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="h1">Card collection</h1>
        <span className="text-xs text-muted">{stats.unique_cards} unique · {stats.total} cards · {stats.sets} sets</span>
      </div>
      <p className="text-xs text-muted">Physical Pokémon TCG cards (English, via TCGdex). Separate from your game saves — nothing here changes game progress.</p>
      <nav className="flex gap-1.5">
        {TABS.map(([k, label]) => <Link key={k} href={`/cards?view=${k}`} className={`btn btn-sm ${view === k ? "btn-primary" : ""}`}>{label}</Link>)}
      </nav>
      {view === "search" && <SearchView sp={sp} canWrite={ctx.canWrite} />}
      {view === "collection" && <CollectionView sp={sp} canWrite={ctx.canWrite} />}
      {view === "sets" && <SetsView sp={sp} />}
    </div>
  );
}

type SP = Record<string, string | string[] | undefined>;

function CardGrid({ cards, owned }: { cards: CardBrief[]; owned: Map<string, { quantity: number; wishlist: boolean }> }) {
  return (
    <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
      {cards.map((c) => {
        const o = owned.get(c.id);
        return (
          <li key={c.id}>
            <Link href={`/cards?card=${c.id}`} className="block text-center text-[11px]">
              <div className="relative">
                <PokemonImg src={cardImage(c.image)} alt={c.name} size={120} className="mx-auto h-[168px] w-full" />
                {o && o.quantity > 0 && <span className="absolute right-1 top-1 rounded-full bg-emerald-600 px-1.5 text-white">×{o.quantity}</span>}
                {o?.wishlist && <span className="absolute left-1 top-1 text-pink-600">♥</span>}
              </div>
              <span className="block truncate font-medium">{c.name}</span>
              <span className="block text-muted">{c.id}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

async function SearchView({ sp, canWrite }: { sp: SP; canWrite: boolean }) {
  const q = first(sp.q) ?? "";
  const set = first(sp.set) ?? "";
  const dex = Number(first(sp.dex)) || 0;
  const cardId = first(sp.card);
  let result: { cards: CardBrief[]; stale: boolean } | null = null;
  let error: string | null = null;
  try {
    if (dex) result = await cardsForSpecies(dex);
    else if (q || set) result = await searchCards({ q, set: set || undefined });
  } catch (e) {
    error = (e as Error).message;
  }
  let detail: Awaited<ReturnType<typeof getCard>> | null = null;
  let detailErr: string | null = null;
  if (cardId) {
    try { detail = await getCard(cardId); } catch (e) { detailErr = (e as Error).message; }
  }
  const owned = ownedByCard([...(result?.cards.map((c) => c.id) ?? []), ...(cardId ? [cardId] : [])]);
  const ownedRows = cardId ? listCollection().filter((r) => r.card_id === cardId) : [];
  const species = dex ? getSpecies(dex) : undefined;

  return (
    <div className="space-y-3">
      <form className="card grid grid-cols-[1fr_auto] gap-2" action="/cards">
        <input type="hidden" name="view" value="search" />
        <input className="input" name="q" defaultValue={q} placeholder="Card name and/or number, e.g. Charizard 4/102" aria-label="Card search" />
        <button className="btn btn-primary">Search</button>
        <input className="input col-span-2" name="set" defaultValue={set} placeholder="Optional set ID, e.g. base1 or swsh3 (see Sets)" aria-label="Set ID" />
      </form>

      {detail && (
        <section className="card grid gap-3 sm:grid-cols-[200px_1fr]">
          <StaleNotice stale={detail.stale} provider="TCGdex" />
          <PokemonImg src={cardImage(detail.card.image, "high")} alt={detail.card.name} size={200} className="mx-auto h-[280px]" />
          <div className="space-y-2">
            <h2 className="h2">{detail.card.name}</h2>
            <p className="muted">
              {detail.card.set.name} · #{detail.card.localId}{detail.card.set.cardCount ? `/${detail.card.set.cardCount.official}` : ""} · <span className="font-mono">{detail.card.id}</span>
              {detail.card.rarity ? ` · ${detail.card.rarity}` : ""}
            </p>
            {!detail.card.image && <p className="text-xs text-amber-600">TCGdex has no image for this card (coverage gap).</p>}
            {detail.card.dexId?.map((d) => { const s = getSpecies(d); return s ? <Link key={d} href={`/pokedex/${s.slug}`} className="chip mr-1">Pokédex: {s.name}</Link> : null; })}
            {ownedRows.length > 0 && (
              <ul className="space-y-1">
                {ownedRows.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="w-36">{VARIANT_LABEL[r.variant] ?? r.variant} · {r.condition}</span>
                    <OwnedRowControls id={r.id} quantity={r.quantity} wishlist={r.wishlist} binder={r.binder} canWrite={canWrite} />
                  </li>
                ))}
              </ul>
            )}
            <AddCardForm cardId={detail.card.id} variants={Object.entries(detail.card.variants ?? {}).filter(([, v]) => v).map(([k]) => k)} binders={binders()} canWrite={canWrite} />
          </div>
        </section>
      )}
      {detailErr && <p className="card text-sm text-red-600">Couldn&apos;t load card {cardId}: {detailErr}</p>}

      {species && <p className="muted">English cards depicting {species.name} (#{species.id}), matched via TCGdex&apos;s National Dex field.</p>}
      {error && <p className="card text-sm text-red-600">Card provider unavailable: {error}</p>}
      {result && <StaleNotice stale={result.stale} provider="TCGdex" />}
      {result && (result.cards.length ? <CardGrid cards={result.cards} owned={owned} /> : <p className="muted">No cards found.</p>)}
      {!result && !detail && !error && <p className="muted">Search by name (“Pikachu”), collector number (“58/102”), or both. Same-name cards in different sets are separate printings with their own IDs.</p>}
    </div>
  );
}

function CollectionView({ sp, canWrite }: { sp: SP; canWrite: boolean }) {
  const wishlist = first(sp.wishlist) === "1";
  const dupes = first(sp.dupes) === "1";
  const binder = first(sp.binder) ?? "";
  const rows = listCollection({ wishlist, duplicates: dupes, binder: binder || undefined });
  const link = (p: Record<string, string>) => `/cards?${new URLSearchParams({ view: "collection", ...(wishlist ? { wishlist: "1" } : {}), ...(dupes ? { dupes: "1" } : {}), ...(binder ? { binder } : {}), ...p })}`;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        <Link href={link({ wishlist: wishlist ? "" : "1" })} className={`btn btn-sm ${wishlist ? "btn-primary" : ""}`}>♥ Wishlist</Link>
        <Link href={link({ dupes: dupes ? "" : "1" })} className={`btn btn-sm ${dupes ? "btn-primary" : ""}`}>Duplicates</Link>
        {binders().map((b) => <Link key={b} href={link({ binder: binder === b ? "" : b })} className={`btn btn-sm ${binder === b ? "btn-primary" : ""}`}>📁 {b}</Link>)}
      </div>
      {rows.length === 0 ? <p className="muted">Nothing here yet. Use Search to add cards.</p> : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="card flex gap-3 p-2">
              <Link href={`/cards?card=${r.card_id}`}><PokemonImg src={cardImage(r.image ?? undefined)} alt={r.card_name} size={64} className="h-[90px]" /></Link>
              <div className="min-w-0 flex-1 space-y-1">
                <Link href={`/cards?card=${r.card_id}`} className="font-semibold hover:underline">{r.card_name}</Link>
                <div className="text-xs text-muted">{r.set_name} · #{r.local_id} · <span className="font-mono">{r.card_id}</span> · {VARIANT_LABEL[r.variant] ?? r.variant} · {r.condition}</div>
                <OwnedRowControls id={r.id} quantity={r.quantity} wishlist={r.wishlist} binder={r.binder} canWrite={canWrite} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

async function SetsView({ sp }: { sp: SP }) {
  const q = (first(sp.q) ?? "").toLowerCase();
  let data: Awaited<ReturnType<typeof listSets>> | null = null;
  let error: string | null = null;
  try { data = await listSets(); } catch (e) { error = (e as Error).message; }
  const ownedSets = new Map<string, number>();
  for (const r of listCollection()) if (r.quantity > 0) ownedSets.set(r.set_id, (ownedSets.get(r.set_id) ?? 0) + 1);
  const sets = (data?.sets ?? []).filter((s) => !q || s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)).reverse();
  return (
    <div className="space-y-3">
      <form action="/cards" className="flex gap-2">
        <input type="hidden" name="view" value="sets" />
        <input className="input" name="q" defaultValue={q} placeholder="Filter sets…" />
        <button className="btn">Filter</button>
      </form>
      {error && <p className="card text-sm text-red-600">Card provider unavailable: {error}</p>}
      {data && <StaleNotice stale={data.stale} provider="TCGdex" />}
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {sets.map((s) => (
          <li key={s.id}>
            <Link href={`/cards/sets/${s.id}`} className="card flex items-center gap-3 p-2 hover:border-accent">
              {s.logo ? <img src={`${s.logo}.webp`} alt="" className="h-8 w-16 object-contain" loading="lazy" /> : <span className="w-16 text-center text-xs text-muted">no logo</span>}
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{s.name}</div>
                <div className="text-xs text-muted"><span className="font-mono">{s.id}</span> · {s.cardCount.total} cards{ownedSets.get(s.id) ? ` · ${ownedSets.get(s.id)} owned` : ""}</div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
