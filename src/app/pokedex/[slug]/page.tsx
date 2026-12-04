import Link from "next/link";
import { notFound } from "next/navigation";
import { catalog, defaultVariety, getSpecies, artworkUrl, varietyLabel, titleCase, collectibleForms } from "@/lib/catalog";
import { getPokemonDetail, getSpeciesDetail, tryProvider, VERSION_LABEL } from "@/lib/providers/pokeapi";
import { wikiSummary } from "@/lib/providers/wikipedia";
import { cardsForSpecies, cardImage } from "@/lib/cards";
import { acquisitionReport, bulbapediaSpeciesLink, evolutionText } from "@/lib/acquisition";
import { gameSpeciesIds } from "@/lib/catalog";
import { getProgress, saveDlc } from "@/lib/progress";
import { listTeams } from "@/lib/teams";
import { pageContext, first } from "@/lib/session";
import { TypeBadge, StaleNotice, ProgressBar } from "@/components/ui";
import { PokemonImg } from "@/components/PokemonImg";
import { AcquisitionList, CategoryTag } from "@/components/AcquisitionList";
import { QuickActions } from "./QuickActions";
import { GAMES } from "@/lib/games";

export const dynamic = "force-dynamic";

const STAT_NAMES: [string, string][] = [["hp", "HP"], ["atk", "Attack"], ["def", "Defense"], ["spa", "Sp. Atk"], ["spd", "Sp. Def"], ["spe", "Speed"]];

function family(speciesId: number) {
  const c = catalog();
  let root = speciesId;
  for (let i = 0; i < 4; i++) {
    const up = c.evoFrom.get(root)?.[0];
    if (!up) break;
    root = up.from;
  }
  const stages: { id: number; depth: number; via?: string[] }[] = [{ id: root, depth: 0 }];
  const walk = (id: number, depth: number) => {
    for (const e of c.evoTo.get(id) ?? []) {
      stages.push({ id: e.to, depth: depth + 1, via: e.details.map(evolutionText) });
      walk(e.to, depth + 1);
    }
  };
  walk(root, 0);
  return stages;
}

export default async function SpeciesPage({ params, searchParams }: PageProps<"/pokedex/[slug]">) {
  const { slug } = await params;
  const sp = await searchParams;
  const species = getSpecies(slug);
  if (!species) notFound();
  const ctx = await pageContext();
  const formParam = first(sp.form);
  const variety = species.varieties.find((v) => v.slug === formParam) ?? defaultVariety(species);

  const [detail, sdetail, wiki, cards] = await Promise.all([
    tryProvider(getPokemonDetail(variety.slug)),
    tryProvider(getSpeciesDetail(species.id)),
    wikiSummary(species).catch(() => null),
    tryProvider(cardsForSpecies(species.id).then((r) => ({ data: r.cards, stale: r.stale, fetchedAt: 0 }))),
  ]);
  const d = "data" in detail ? detail.data : null;
  const s = "data" in sdetail ? sdetail.data : null;
  const stale = ("stale" in detail && detail.stale) || ("stale" in sdetail && sdetail.stale);

  const active = ctx.active;
  const game = active ? GAMES[active.game] : null;
  const preferred = [active?.game, "y", "x", "sword", "shield"].filter(Boolean) as string[];
  const flavor = s
    ? [...s.flavor].sort((a, b) => {
        const ia = preferred.indexOf(a.version), ib = preferred.indexOf(b.version);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      })
    : [];
  const report = active ? acquisitionReport(species.id, { game: active.game, dlc: saveDlc(active) }, gameSpeciesIds(active.game).has(species.id)) : null;
  const prog = active ? getProgress(active.id, `s:${species.id}`) : undefined;
  const teams = active ? listTeams().filter((t) => t.game === active.game).map((t) => ({ id: t.id, name: t.name, size: t.members.length })) : [];
  const fam = family(species.id);
  const forms = active ? collectibleForms(species.id, active.game) : [];
  const art = d?.artwork ?? artworkUrl(variety.id);

  return (
    <div className="space-y-4">
      <Link href="/pokedex" className="link text-sm">← Pokédex</Link>
      {stale && <StaleNotice stale provider="PokéAPI" />}
      <div className="grid gap-4 md:grid-cols-[1fr_1.2fr]">
        <section className="card flex flex-col items-center gap-2 text-center">
          <PokemonImg src={art} alt={species.name} size={220} />
          <div className="text-sm text-muted">#{String(species.id).padStart(4, "0")} · Generation {species.gen}{s?.genus ? ` · ${s.genus}` : ""}</div>
          <h1 className="h1">{varietyLabel(variety.slug)}</h1>
          <div className="flex gap-1">{(d?.types ?? variety.types).map((t) => <TypeBadge key={t} type={t} />)}</div>
          {species.varieties.length > 1 && (
            <div className="flex flex-wrap justify-center gap-1 pt-1">
              {species.varieties.map((v) => (
                <Link key={v.slug} href={`/pokedex/${species.slug}?form=${v.slug}`} className={`chip ${v.slug === variety.slug ? "border-accent text-accent" : ""}`}>
                  {v.isDefault ? "Default" : titleCase(v.slug.slice(species.slug.length + 1))}
                </Link>
              ))}
            </div>
          )}
          {"error" in detail && <p className="text-sm text-red-600">Details unavailable: PokéAPI unreachable and not cached yet. Catalog data shown.</p>}
        </section>

        <div className="space-y-4">
          <QuickActions
            save={active ? { id: active.id, name: active.name, gameName: game!.name } : null}
            gameKey={active?.game ?? null}
            entry={`s:${species.id}`}
            initial={{ seen: !!prog?.seen, caught: !!prog?.caught, stored: !!prog?.stored, box: prog?.box ?? null, slot: prog?.slot ?? null, trade_count: prog?.trade_count ?? 0 }}
            notes={prog?.notes ?? null}
            teams={teams}
            pokemon={variety.slug}
            canWrite={ctx.canWrite}
          />
          {report && game && (
            <section className="card space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="h2">Where to get it in {game.name}</h2>
                {report.exclusiveToCounterpart && <CategoryTag category="version-trade" />}
                {report.exclusiveToThisVersion && <span className="chip">{game.short} exclusive</span>}
              </div>
              {report.acquisitions.length > 0 && <AcquisitionList items={report.acquisitions} />}
              {report.evolutionPaths.slice(0, 2).map((p) => (
                <div key={p.from.id} className="text-sm">
                  <CategoryTag category="evolution" />{" "}
                  {p.steps.map((st) => `${st.from.name} → ${st.to.name} (${st.text.join(" or ")})`).join(", ")}
                  <div className="pl-2 pt-1"><AcquisitionList items={p.fromAcquisitions} max={3} /></div>
                </div>
              ))}
              {report.breedFrom && !report.acquisitions.length && <p className="text-sm"><CategoryTag category="breed" /> Hatch from an Egg of {report.breedFrom.name}</p>}
              {report.exclusiveToCounterpart && <p className="text-sm">Not obtainable in {game.short} per source data — trade from {game.counterpartName}.</p>}
              {report.notes.map((n) => <p key={n} className="muted">{n}</p>)}
            </section>
          )}
        </div>
      </div>

      <section className="card space-y-2">
        <h2 className="h2">Lore &amp; Pokédex Entries</h2>
        {flavor.length === 0 && <p className="muted">{s ? "No English Pokédex entries in PokéAPI." : "Pokédex entries unavailable (PokéAPI unreachable, not cached)."}</p>}
        <ul className="space-y-2">
          {flavor.slice(0, 6).map((f) => (
            <li key={f.version} className={`rounded-lg border-l-4 pl-3 ${preferred.slice(0, 1).includes(f.version) ? "border-accent" : "border-border"}`}>
              <div className="text-xs font-semibold uppercase text-muted">Pokémon {VERSION_LABEL[f.version] ?? titleCase(f.version)}</div>
              <p className="text-sm">{f.text}</p>
            </li>
          ))}
        </ul>
        {flavor.length > 6 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">{flavor.length - 6} more entries</summary>
            <ul className="mt-2 space-y-2">
              {flavor.slice(6).map((f) => (
                <li key={f.version} className="border-l-4 border-border pl-3">
                  <div className="text-xs font-semibold uppercase text-muted">Pokémon {VERSION_LABEL[f.version] ?? titleCase(f.version)}</div>
                  <p>{f.text}</p>
                </li>
              ))}
            </ul>
          </details>
        )}
        {wiki && (
          <div className="rounded-lg bg-background p-3 text-sm">
            <div className="text-xs font-semibold uppercase text-muted">Background</div>
            <p className="line-clamp-6">{wiki.extract}</p>
            <Link href={wiki.url} target="_blank" rel="noreferrer" className="link text-xs">Source: Wikipedia — {wiki.title}</Link>
          </div>
        )}
        <p className="text-xs text-muted">
          Sources:{" "}
          <Link className="link" target="_blank" rel="noreferrer" href={`https://pokeapi.co/api/v2/pokemon-species/${species.id}`}>PokéAPI species</Link>
          {" · "}
          <Link className="link" target="_blank" rel="noreferrer" href={bulbapediaSpeciesLink(species).url}>Bulbapedia</Link>
          {!wiki && " · No background summary: no clearly matching Wikipedia article."}
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="card space-y-2">
          <h2 className="h2">Base stats</h2>
          {d ? (
            <>
              {STAT_NAMES.map(([k, label]) => (
                <div key={k} className="grid grid-cols-[4.5rem_2.5rem_1fr] items-center gap-2 text-sm">
                  <span className="text-muted">{label}</span>
                  <span className="text-right font-mono">{d.stats[k]}</span>
                  <ProgressBar value={d.stats[k] ?? 0} total={255} color={(d.stats[k] ?? 0) >= 100 ? "#16a34a" : (d.stats[k] ?? 0) >= 60 ? "#eab308" : "#ef4444"} />
                </div>
              ))}
              <div className="text-sm text-muted">Total {Object.values(d.stats).reduce((a, b) => a + b, 0)}</div>
            </>
          ) : (
            <p className="muted">Stats unavailable offline for uncached Pokémon.</p>
          )}
        </section>
        <section className="card space-y-2">
          <h2 className="h2">Abilities</h2>
          {d ? (
            <ul className="space-y-1.5 text-sm">
              {d.abilities.map((a) => {
                const row = catalog().abilities.get(a.slug);
                return (
                  <li key={a.slug}>
                    <span className="font-medium">{row?.name ?? titleCase(a.slug)}</span>
                    {a.hidden && <span className="chip ml-1">Hidden</span>}
                    {row?.short && <div className="text-xs text-muted">{row.short}</div>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">Abilities unavailable offline for uncached Pokémon.</p>
          )}
        </section>
      </div>

      <section className="card space-y-2">
        <h2 className="h2">Evolution family</h2>
        {fam.length === 1 ? (
          <p className="muted">Does not evolve.</p>
        ) : (
          <ol className="flex flex-wrap items-start gap-3">
            {fam.map((st) => {
              const sp2 = getSpecies(st.id)!;
              return (
                <li key={st.id} className="flex items-center gap-2">
                  {st.depth > 0 && <span className="max-w-40 text-xs text-muted">→ {st.via?.join(" / ")}</span>}
                  <Link href={`/pokedex/${sp2.slug}`} className={`flex flex-col items-center rounded-lg p-1 ${sp2.id === species.id ? "ring-2 ring-accent" : ""}`}>
                    <PokemonImg src={artworkUrl(defaultVariety(sp2).id)} alt={sp2.name} size={64} />
                    <span className="text-xs font-medium">{sp2.name}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
        {fam.length > 1 && <p className="text-[11px] text-muted">Evolution methods from PokéAPI cover all games; some may not apply to the game you&apos;re playing.</p>}
      </section>

      {forms.length > 0 && game && (
        <section className="card space-y-2">
          <h2 className="h2">Collectible forms in {game.name}</h2>
          <div className="flex flex-wrap gap-1">{forms.map((f) => <span key={f.key} className="chip">{f.label}</span>)}</div>
          <p className="text-xs text-muted">Track these in the Living Dex → Forms checklist. Per-form availability isn&apos;t fully verified.</p>
        </section>
      )}

      <section className="card space-y-2">
        <div className="flex items-baseline justify-between">
          <h2 className="h2">Trading cards</h2>
          <Link href={`/cards?dex=${species.id}`} className="link text-sm">See all in Cards →</Link>
        </div>
        {"error" in cards ? (
          <p className="muted">Card provider (TCGdex) unavailable right now.</p>
        ) : cards.data.length === 0 ? (
          <p className="muted">No English cards found for #{species.id} in TCGdex.</p>
        ) : (
          <>
            <ul className="flex gap-2 overflow-x-auto pb-1">
              {cards.data.slice(0, 12).map((c) => (
                <li key={c.id} className="shrink-0">
                  <Link href={`/cards?card=${c.id}`} className="block w-24 text-center text-[11px]">
                    <PokemonImg src={cardImage(c.image)} alt={c.name} size={96} className="h-[134px]" />
                    <span className="block truncate">{c.name}</span>
                    <span className="block text-muted">{c.id}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="text-[11px] text-muted">{cards.data.length} cards matched by National Dex number (TCGdex dexId). Card ownership never changes game progress.</p>
          </>
        )}
      </section>
    </div>
  );
}
