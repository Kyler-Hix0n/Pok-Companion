import Link from "next/link";
import { pageContext, first } from "@/lib/session";
import { tradeList, allTradeLists, type TradeRow } from "@/lib/dexview";
import { getSave } from "@/lib/progress";
import { spriteUrl } from "@/lib/catalog";
import { GAMES } from "@/lib/games";
import { PokemonImg } from "@/components/PokemonImg";
import { Empty } from "@/components/ui";

export const dynamic = "force-dynamic";

function Section({ title, list, empty, all }: { title: string; list: TradeRow[]; empty: string; all: boolean }) {
  return (
    <section className="space-y-2">
      <h2 className="h2">{title} <span className="text-sm font-normal text-muted">({list.length})</span></h2>
      {list.length === 0 ? <p className="muted">{empty}</p> : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {list.map((r) => (
            <li key={`${r.saveId}-${r.kind}-${r.entry}-${r.shiny}`} className="card flex items-center gap-2 p-2">
              <PokemonImg src={spriteUrl(r.pokemonId)} alt={r.name} size={44} />
              <div className="min-w-0 flex-1">
                <Link href={`/pokedex/${r.slug}`} className="block truncate font-semibold hover:underline">{r.name}</Link>
                <div className="truncate text-xs text-muted">{r.detail}{all ? ` · ${r.saveName}` : ""}</div>
              </div>
              {r.kind === "offer" && <span className="chip">×{r.quantity}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}


export default async function TradePage({ searchParams }: PageProps<"/trade">) {
  const sp = await searchParams;
  const ctx = await pageContext();
  const all = first(sp.all) === "1";
  const save = (Number(first(sp.save)) && getSave(Number(first(sp.save)))) || ctx.active;
  if (!save && !all) return <Empty title="No save yet"><Link href="/saves" className="link">Create a save</Link> first.</Empty>;
  const rows = all ? allTradeLists() : tradeList(save!);
  const needs = rows.filter((r) => r.kind === "need");
  const offers = rows.filter((r) => r.kind === "offer");

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="h1">Trade List</h1>
        <div className="flex gap-1.5">
          <Link href="/trade" className={`btn btn-sm ${!all ? "btn-primary" : ""}`}>Active save</Link>
          <Link href="/trade?all=1" className={`btn btn-sm ${all ? "btn-primary" : ""}`}>All saves</Link>
        </div>
      </div>
      {!all && save && <p className="muted">{GAMES[save.game].name} · {save.name}. Version exclusives come from encounter/evolution data; offers are entries where you set a “For trade” count.</p>}
      <Section title="Need (missing version exclusives)" list={needs} all={all} empty="No missing version exclusives." />
      <Section title="Offer (duplicates available)" list={offers} all={all} empty="Set a “For trade” count on any Living Dex entry to list it here." />
    </div>
  );
}
