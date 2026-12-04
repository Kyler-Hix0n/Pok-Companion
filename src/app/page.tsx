import Link from "next/link";
import { pageContext } from "@/lib/session";
import { saveSummary } from "@/lib/progress";
import { GAMES } from "@/lib/games";
import { listTeams } from "@/lib/teams";
import { collectionStats } from "@/lib/cards";
import { lastSuccess } from "@/lib/sheets/sync";
import { ProgressBar } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Home() {
  const ctx = await pageContext();
  const active = ctx.active;
  const summary = active ? saveSummary(active) : [];
  const teams = listTeams();
  const cards = collectionStats();
  const sync = lastSuccess();

  return (
    <div className="space-y-4">
      {active ? (
        <section className="card space-y-3" style={{ borderTop: `4px solid ${GAMES[active.game].accent}` }}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase text-muted">Active save · {GAMES[active.game].name}</div>
              <h1 className="h1">{active.name}</h1>
            </div>
            <Link href="/saves" className="btn btn-sm">Switch / manage</Link>
          </div>
          <ul className="space-y-2">
            {summary.map(({ dex, stats }) => (
              <li key={dex.key}>
                <Link href={dex.locked ? "/saves" : `/dex?dex=${dex.key}`} className="block">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium">{dex.label}</span>
                    <span className="font-mono text-xs text-muted">{dex.locked ? "DLC not owned" : `${stats.seen} seen · ${stats.caught} caught · ${stats.stored} stored / ${stats.total}`}</span>
                  </div>
                  {!dex.locked && <ProgressBar value={stats.caught} total={stats.total} color={GAMES[active.game].accent} />}
                </Link>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-3 gap-2">
            <Link href="/dex?filter=missing" className="btn">Missing</Link>
            <Link href="/catch?now=1" className="btn btn-primary">Catchable now</Link>
            <Link href="/trade" className="btn">Trade list</Link>
          </div>
        </section>
      ) : (
        <section className="card space-y-2">
          <h1 className="h1">Welcome to Live Pokédex</h1>
          <p className="muted">Create a Pokémon Y, Sword or Shield save to start tracking your Living Dex.</p>
          <Link href="/saves" className="btn btn-primary">Create a save</Link>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/pokedex" className="card hover:border-accent">
          <div className="h2">🔎 Pokédex</div>
          <p className="muted">All species, forms, lore and where to catch them.</p>
        </Link>
        <Link href="/teams" className="card hover:border-accent">
          <div className="h2">⚔️ Teams</div>
          <p className="muted">{teams.length} team{teams.length === 1 ? "" : "s"} · coverage, legality, training checklists.</p>
        </Link>
        <Link href="/share" className="card hover:border-accent">
          <div className="h2">📤 Share</div>
          <p className="muted">{sync ? `Last synced ${new Date(sync.finished_at + "Z").toLocaleString()}` : "Publish progress to Google Sheets or CSV."}</p>
        </Link>
        <Link href="/cards" className="card hover:border-accent">
          <div className="h2">🃏 Cards</div>
          <p className="muted">{cards.unique_cards} unique cards · {cards.total} total · {cards.wishlist} wishlisted.</p>
        </Link>
      </div>

      {ctx.saves.length > 1 && (
        <section className="card">
          <h2 className="h2 mb-2">All saves</h2>
          <ul className="divide-y divide-border">
            {ctx.saves.map((s) => {
              const main = saveSummary(s)[0];
              return (
                <li key={s.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span className="truncate"><span className="font-semibold">{GAMES[s.game].short}</span> · {s.name}</span>
                  <span className="shrink-0 font-mono text-xs text-muted">{main.dex.label}: {main.stats.caught}/{main.stats.total}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
