import Link from "next/link";
import { pageContext, first } from "@/lib/session";
import { livingDexView, type DexFilter, type DexMode } from "@/lib/dexview";
import { getSave } from "@/lib/progress";
import { GAMES } from "@/lib/games";
import { ProgressBar, Empty } from "@/components/ui";
import { DexList } from "./DexList";

export const dynamic = "force-dynamic";

const FILTERS: [DexFilter, string][] = [["all", "All"], ["missing", "Not caught"], ["not-stored", "Not stored"], ["not-seen", "Not seen"], ["stored", "Stored"]];
const MODES: [DexMode, string][] = [["base", "Dex"], ["forms", "Forms"], ["shiny", "Shiny"]];

export default async function DexPage({ searchParams }: PageProps<"/dex">) {
  const sp = await searchParams;
  const ctx = await pageContext();
  const saveParam = Number(first(sp.save));
  const save = (saveParam && getSave(saveParam)) || ctx.active;
  if (!save) return <Empty title="No save yet"><Link href="/saves" className="link">Create a Pokémon Y, Sword or Shield save</Link> to start your Living Dex.</Empty>;
  const mode = (first(sp.mode) as DexMode) || "base";
  const filter = (first(sp.filter) as DexFilter) || "all";
  const game = GAMES[save.game];
  const view = livingDexView(save, first(sp.dex), mode, filter);
  const href = (p: Record<string, string>) => `/dex?${new URLSearchParams({ dex: view.dex.key, mode, filter, ...p })}`;
  const st = view.stats;

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="h1">Living Dex</h1>
        <span className="truncate text-sm text-muted">{game.name} · {save.name}</span>
      </div>

      <nav className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1" aria-label="Regional dex">
        {view.dexes.map((d) =>
          d.locked ? (
            <span key={d.key} className="chip shrink-0 text-muted" title="DLC not owned on this save">🔒 {d.label}</span>
          ) : (
            <Link key={d.key} href={href({ dex: d.key })} className={`btn btn-sm shrink-0 ${d.key === view.dex.key ? "btn-primary" : ""}`}>{d.label}</Link>
          ),
        )}
      </nav>

      <section className="card space-y-2" style={{ borderTop: `4px solid ${game.accent}` }}>
        <div className="grid grid-cols-3 text-center">
          <div><div className="text-2xl font-bold text-sky-600">{st.seen}</div><div className="text-xs text-muted">Seen</div></div>
          <div><div className="text-2xl font-bold text-emerald-600">{st.caught}</div><div className="text-xs text-muted">Caught · {st.pctCaught}%</div></div>
          <div><div className="text-2xl font-bold text-violet-600">{st.stored}</div><div className="text-xs text-muted">In Living Dex · {st.pctStored}%</div></div>
        </div>
        <ProgressBar value={st.caught} total={st.total} color={game.accent} />
        <p className="text-center text-xs text-muted">
          {view.dex.label}: {st.total} Pokémon. Optional checklists don&apos;t count toward this total — Forms {view.optional.formsStored}/{view.optional.formsTotal} stored · Shiny {view.optional.shinyStored}/{view.optional.shinyTotal} stored.
        </p>
      </section>

      <div className="flex flex-wrap gap-1.5">
        {MODES.map(([m, label]) => <Link key={m} href={href({ mode: m })} className={`btn btn-sm ${m === mode ? "btn-primary" : ""}`}>{label}</Link>)}
        <span className="mx-1 w-px bg-border" />
        {FILTERS.map(([f, label]) => <Link key={f} href={href({ filter: f })} className={`btn btn-sm ${f === filter ? "btn-primary" : ""}`}>{label}</Link>)}
      </div>
      <p className="text-xs text-muted">S = Seen · C = Caught (obtained) · L = In Living Dex (specimen currently stored). Un-ticking L keeps Caught. Tap a name for box/slot notes.</p>

      <DexList key={`${save.id}-${view.dex.key}-${mode}-${filter}`} saveId={save.id} rows={view.rows} canWrite={ctx.canWrite} mode={mode} />
    </div>
  );
}
