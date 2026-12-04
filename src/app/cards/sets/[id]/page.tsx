import Link from "next/link";
import { cardImage, getSet, setProgress } from "@/lib/cards";
import { first } from "@/lib/session";
import { PokemonImg } from "@/components/PokemonImg";
import { ProgressBar, StaleNotice } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function SetPage({ params, searchParams }: PageProps<"/cards/sets/[id]">) {
  const { id } = await params;
  const show = first((await searchParams).show) ?? "all";
  let data: Awaited<ReturnType<typeof getSet>> | null = null;
  let error: string | null = null;
  try { data = await getSet(id); } catch (e) { error = (e as Error).message; }
  if (!data) return <div className="space-y-2"><Link href="/cards?view=sets" className="link text-sm">← Sets</Link><p className="card text-red-600">Couldn&apos;t load set {id}: {error}</p></div>;
  const { set, stale } = data;
  const p = setProgress(set.id, set.cards);
  const cards = set.cards.filter((c) => {
    const o = p.owned.get(c.id);
    if (show === "owned") return (o?.quantity ?? 0) > 0;
    if (show === "missing") return !(o?.quantity ?? 0);
    if (show === "wishlist") return o?.wishlist;
    if (show === "dupes") return (o?.quantity ?? 0) > 1;
    return true;
  });
  const gap = set.coverage.listed < set.coverage.total;

  return (
    <div className="space-y-3">
      <Link href="/cards?view=sets" className="link text-sm">← Sets</Link>
      <StaleNotice stale={stale} provider="TCGdex" />
      <section className="card space-y-2">
        <div className="flex items-center gap-3">
          {set.logo && <img src={`${set.logo}.webp`} alt="" className="h-10 w-24 object-contain" />}
          <div>
            <h1 className="h1">{set.name}</h1>
            <div className="text-xs text-muted"><span className="font-mono">{set.id}</span>{set.serie ? ` · ${set.serie}` : ""}{set.releaseDate ? ` · ${set.releaseDate}` : ""}</div>
          </div>
        </div>
        <div className="flex justify-between text-sm"><span>Owned {p.ownedCount} / {p.total}</span><span>{p.pct}%</span></div>
        <ProgressBar value={p.ownedCount} total={p.total} />
        {(gap || set.coverage.missingImages > 0) && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Provider coverage: TCGdex lists {set.coverage.listed} of {set.coverage.total} cards{set.coverage.missingImages ? `; ${set.coverage.missingImages} without images` : ""}. Progress is measured against listed cards.
          </p>
        )}
      </section>
      <nav className="flex flex-wrap gap-1.5">
        {[["all", "All"], ["owned", "Owned"], ["missing", "Missing"], ["wishlist", "Wishlist"], ["dupes", "Duplicates"]].map(([k, l]) => (
          <Link key={k} href={`/cards/sets/${set.id}?show=${k}`} className={`btn btn-sm ${show === k ? "btn-primary" : ""}`}>{l}</Link>
        ))}
      </nav>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
        {cards.map((c) => {
          const o = p.owned.get(c.id);
          const have = (o?.quantity ?? 0) > 0;
          return (
            <li key={c.id}>
              <Link href={`/cards?card=${c.id}`} className={`block text-center text-[11px] ${have ? "" : "opacity-45"}`}>
                <div className="relative">
                  <PokemonImg src={cardImage(c.image)} alt={c.name} size={100} className="mx-auto h-[140px] w-full" />
                  {have && <span className="absolute right-1 top-1 rounded-full bg-emerald-600 px-1.5 text-white">×{o!.quantity}</span>}
                  {o?.wishlist && <span className="absolute left-1 top-1 text-pink-600">♥</span>}
                </div>
                <span className="block truncate">#{c.localId} {c.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
