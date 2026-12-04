import Link from "next/link";
import { pageContext, first } from "@/lib/session";
import { catchNext, type CatchFilters } from "@/lib/dexview";
import { gameLocations, CATEGORY_LABEL, METHOD_LABEL, type AcqCategory } from "@/lib/acquisition";
import { catalog, spriteUrl } from "@/lib/catalog";
import { getSave, getUnlocked, saveDexes } from "@/lib/progress";
import { GAMES, DLC_NAMES } from "@/lib/games";
import { titleCase } from "@/lib/format";
import { AcquisitionList, CategoryTag } from "@/components/AcquisitionList";
import { PokemonImg } from "@/components/PokemonImg";
import { ProgressToggles } from "@/components/ProgressToggles";
import { Empty } from "@/components/ui";
import { AreasManager } from "./AreasManager";

export const dynamic = "force-dynamic";

const CATS: AcqCategory[] = ["wild", "static", "gift", "fossil", "npc-trade", "raid", "friend-safari", "evolution", "breed", "version-trade", "unknown"];

export default async function CatchPage({ searchParams }: PageProps<"/catch">) {
  const sp = await searchParams;
  const ctx = await pageContext();
  const saveParam = Number(first(sp.save));
  const save = (saveParam && getSave(saveParam)) || ctx.active;
  if (!save) return <Empty title="No save yet"><Link href="/saves" className="link">Create a save</Link> first.</Empty>;
  const game = GAMES[save.game];
  const on = (k: string) => first(sp[k]) === "1";
  const filters: CatchFilters = {
    dex: first(sp.dex) || undefined,
    location: first(sp.location) || undefined,
    category: (first(sp.category) as AcqCategory) || "",
    method: first(sp.method) || undefined,
    unlockedOnly: on("unlocked"),
    catchableNow: on("now"),
    excludeWildArea: on("nowild"),
    earlyRoutes: on("early"),
    includePostgame: first(sp.postgame) ? on("postgame") : undefined,
  };
  const result = catchNext(save, filters);
  const locations = gameLocations(save.game, { excludeWildArea: filters.excludeWildArea }).filter((l) => !l.dlc || (l.dlc === "ioa" ? save.dlc_ioa : save.dlc_ct));
  const allLocations = gameLocations(save.game).filter((l) => !l.dlc || (l.dlc === "ioa" ? save.dlc_ioa : save.dlc_ct));
  const methods = [...new Set(catalog().encounters.filter((e) => e.g === save.game).map((e) => e.m))].sort();
  const items = result.items.slice(0, 200);

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="h1">Catch Next</h1>
        <span className="truncate text-sm text-muted">{game.name} · {save.name}</span>
      </div>

      <form className="card grid grid-cols-2 gap-2 sm:grid-cols-4" action="/catch">
        <input type="hidden" name="save" value={save.id} />
        <label className="col-span-2 sm:col-span-1"><span className="label">Area</span>
          <select name="location" defaultValue={filters.location ?? ""} className="input">
            <option value="">Any area</option>
            {locations.map((l) => <option key={l.slug} value={l.slug}>{l.name}</option>)}
          </select>
        </label>
        <label><span className="label">How</span>
          <select name="category" defaultValue={filters.category ?? ""} className="input">
            <option value="">Any method</option>
            {CATS.filter((c) => (c !== "friend-safari" || save.game === "y") && (c !== "raid" || save.game !== "y")).map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </select>
        </label>
        <label><span className="label">Encounter</span>
          <select name="method" defaultValue={filters.method ?? ""} className="input">
            <option value="">Any encounter</option>
            {methods.map((m) => <option key={m} value={m}>{METHOD_LABEL[m] ?? titleCase(m)}</option>)}
          </select>
        </label>
        <label><span className="label">Dex</span>
          <select name="dex" defaultValue={filters.dex ?? ""} className="input">
            <option value="">All regional</option>
            {saveDexes(save).filter((d) => !d.locked).map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
          </select>
        </label>
        <div className="col-span-2 flex flex-wrap gap-x-4 gap-y-2 text-sm sm:col-span-4">
          <label className="flex items-center gap-2"><input type="checkbox" name="now" value="1" defaultChecked={filters.catchableNow} className="h-5 w-5" /> <b>Catchable Now</b></label>
          <label className="flex items-center gap-2"><input type="checkbox" name="unlocked" value="1" defaultChecked={filters.unlockedOnly} className="h-5 w-5" /> Unlocked areas only</label>
          {game.region === "galar" && (
            <>
              <label className="flex items-center gap-2"><input type="checkbox" name="early" value="1" defaultChecked={filters.earlyRoutes} className="h-5 w-5" /> Routes 1–4</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="nowild" value="1" defaultChecked={filters.excludeWildArea} className="h-5 w-5" /> Exclude Wild Area</label>
            </>
          )}
          <label className="flex items-center gap-2"><input type="checkbox" name="postgame" value="1" defaultChecked={result.postgameOk} className="h-5 w-5" /> Include postgame</label>
        </div>
        <div className="col-span-2 flex gap-2 sm:col-span-4">
          <button className="btn btn-primary flex-1">Apply filters</button>
          <Link href={`/catch?save=${save.id}`} className="btn">Reset</Link>
        </div>
      </form>

      <AreasManager saveId={save.id} locations={allLocations} unlocked={[...getUnlocked(save.id)]} canWrite={ctx.canWrite} />

      <p className="muted">
        {result.items.length} missing Pokémon match{filters.catchableNow ? " — Catchable Now = direct wild/one-time encounters in unlocked areas" : ""}.
        {filters.catchableNow && result.unlockedCount === 0 && " Mark some areas unlocked above first."}
        {!result.postgameOk && " Postgame encounters hidden (tick “Beat the Champion” on the save or “Include postgame”)."}
      </p>

      <ul className="space-y-2">
        {items.map((it) => (
          <li key={it.speciesId} className="card space-y-2 p-3">
            <div className="flex items-center gap-2">
              <PokemonImg src={spriteUrl(it.pokemonId)} alt={it.name} size={48} />
              <div className="min-w-0 flex-1">
                <Link href={`/pokedex/${it.slug}`} className="font-semibold hover:underline">{it.name}</Link>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  <span className="text-[11px] text-muted">#{it.number}{it.seen ? " · seen" : ""}</span>
                  {it.catchableNow && <span className="chip border-emerald-500 text-emerald-700 dark:text-emerald-300">Catchable now</span>}
                  {it.exclusiveToCounterpart && <CategoryTag category="version-trade" />}
                  {it.requiresDlc && <span className="chip">{DLC_NAMES[it.requiresDlc as "ioa" | "ct"]}</span>}
                </div>
              </div>
            </div>
            <ProgressToggles saveId={save.id} entry={`s:${it.speciesId}`} size="sm" disabled={!ctx.canWrite} initial={{ seen: it.seen, caught: false, stored: false }} />
            {it.acquisitions.length > 0 && <AcquisitionList items={it.acquisitions} max={4} />}
            {it.evolutionPaths.slice(0, 2).map((p) => (
              <div key={p.from.id} className="text-sm">
                <CategoryTag category="evolution" /> {p.steps.map((s) => `${s.from.name} → ${s.to.name} (${s.text.join(" or ")})`).join(", ")}
                <div className="pl-2 pt-1"><AcquisitionList items={p.fromAcquisitions} max={2} /></div>
              </div>
            ))}
            {it.breedFrom && !it.acquisitions.length && !it.evolutionPaths.length && <p className="text-sm"><CategoryTag category="breed" /> Hatch from an Egg of {it.breedFrom.name}</p>}
            {it.exclusiveToCounterpart && <p className="text-sm">Trade from {game.counterpartName}.</p>}
            {it.notes.length > 0 && <p className="text-xs text-muted">{it.notes.join(" ")}</p>}
          </li>
        ))}
      </ul>
      {result.items.length > items.length && <p className="muted text-center">Showing first {items.length}. Narrow the filters to see more.</p>}
    </div>
  );
}
