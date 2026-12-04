import Link from "next/link";
import { notFound } from "next/navigation";
import { pageContext } from "@/lib/session";
import { analyzeTeam, getTasks, getTeam, toExportMembers } from "@/lib/teams";
import { toShowdown } from "@/lib/showdown";
import { teamDefense, MODELED_ABILITIES, NATURES, TYPES } from "@/lib/typechart";
import { catalog, spriteUrl, varietyLabel, getSpecies } from "@/lib/catalog";
import { pokedexIndex } from "@/lib/pokedex-index";
import { getSave, listSaves } from "@/lib/progress";
import { GAMES } from "@/lib/games";
import { megaStones } from "@/lib/curated";
import { titleCase } from "@/lib/format";
import { PokemonImg } from "@/components/PokemonImg";
import { StatusPill, TypeBadge } from "@/components/ui";
import { CategoryTag } from "@/components/AcquisitionList";
import { MemberEditor } from "./MemberEditor";
import { AddMember, ShowdownExport, TeamSettings, TrainingChecklist } from "./TeamClient";

export const dynamic = "force-dynamic";

const multLabel = (m: number) => (m === 0 ? "0" : m === 0.25 ? "¼" : m === 0.5 ? "½" : m === 1 ? "" : m === 1.25 ? "1¼" : `${m}`);
const multClass = (m: number) =>
  m === 0 ? "bg-gray-800 text-white" : m < 1 ? "bg-emerald-200 text-emerald-900 dark:bg-emerald-800 dark:text-emerald-100" : m > 1 ? "bg-red-200 text-red-900 dark:bg-red-800 dark:text-red-100" : "";

export default async function TeamPage({ params }: PageProps<"/teams/[id]">) {
  const id = Number((await params).id);
  const team0 = getTeam(id);
  if (!team0) notFound();
  const ctx = await pageContext();
  const { team, analyses } = await analyzeTeam(id);
  const game = GAMES[team.game];
  const save = team.save_id ? getSave(team.save_id) : null;
  const tasks = getTasks(id);
  const defense = teamDefense(analyses.map((a) => ({ label: a.label, types: a.effectiveTypes, ability: a.member.ability })));
  const unmodeled = analyses.filter((a) => a.member.ability && !MODELED_ABILITIES[a.member.ability]).map((a) => `${a.label} (${catalog().abilities.get(a.member.ability!)?.name ?? a.member.ability})`);

  const allowedSpecies = pokedexIndex().filter((r) => (team.game === "y" ? r.id <= 721 : true));
  const speciesOptions = allowedSpecies.flatMap((r) => [{ slug: r.slug, label: r.name }, ...r.forms.filter((f) => !/mega|gmax|primal|totem/.test(f.slug)).map((f) => ({ slug: f.slug, label: varietyLabel(f.slug) }))]);
  const items = [...catalog().items.values()]
    .filter((i) => (i.category === "mega-stones" ? team.game === "y" && megaStones().some((m) => m.item === i.slug) : i.gens.includes(game.gen)))
    .map((i) => ({ slug: i.slug, name: i.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const showdown = toShowdown(toExportMembers(analyses.map((a) => a.member)));

  return (
    <div className="space-y-4">
      <Link href="/teams" className="link text-sm">← Teams</Link>
      <div className="card space-y-2" style={{ borderTop: `4px solid ${game.accent}` }}>
        <div className="text-xs font-semibold uppercase text-muted">{game.name}{save ? ` · linked to ${save.name}` : ""}</div>
        <TeamSettings team={team} saves={listSaves().filter((s) => s.game === team.game).map((s) => ({ id: s.id, name: s.name }))} canWrite={ctx.canWrite} />
        <AddMember teamId={team.id} options={speciesOptions} full={analyses.length >= 6} canWrite={ctx.canWrite} />
      </div>

      <section className="space-y-2">
        <h2 className="h2">Members ({analyses.length}/6)</h2>
        {analyses.length === 0 && <p className="muted">Add up to six Pokémon. You can also use “Add to Team” on any Pokédex page.</p>}
        {analyses.map((a) => {
          const sp = getSpecies(a.member.species_id)!;
          const megas = game.hasMega ? sp.varieties.filter((v) => /-mega/.test(v.slug)).map((v) => ({ slug: v.slug, label: varietyLabel(v.slug) })) : [];
          const varieties = sp.varieties.filter((v) => !/-mega|-gmax|-primal|-totem/.test(v.slug)).map((v) => ({ slug: v.slug, label: varietyLabel(v.slug) }));
          return (
            <details key={a.member.id} className="card" open={analyses.length <= 2}>
              <summary className="flex cursor-pointer list-none items-center gap-2">
                <PokemonImg src={spriteUrl(catalog().varietyBySlug.get(a.member.pokemon)?.id ?? sp.id)} alt={a.label} size={56} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{a.label}{a.member.nickname ? <span className="font-normal text-muted"> ({varietyLabel(a.member.pokemon)})</span> : null}</div>
                  <div className="flex flex-wrap gap-1">{a.effectiveTypes.map((t) => <TypeBadge key={t} type={t} small />)}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <StatusPill status={a.availability.status}>{a.availability.text}</StatusPill>
                    {a.inSave && <StatusPill status={a.inSave.stored ? "legal" : a.inSave.caught ? "trade" : "illegal"}>{a.inSave.stored ? "Stored in save" : a.inSave.caught ? "Caught, not stored" : "Not obtained yet"}</StatusPill>}
                  </div>
                </div>
              </summary>
              <ul className="mt-3 space-y-1 text-xs">
                <li><StatusPill status={a.form.status}>Form</StatusPill> {a.form.text}</li>
                {a.member.ability && <li><StatusPill status={a.ability.status}>Ability</StatusPill> {a.ability.text}{!a.ability.modeled ? " · effect not modeled in type chart" : ""}</li>}
                {a.member.item && <li><StatusPill status={a.item.status}>Item</StatusPill> {catalog().items.get(a.member.item)?.name ?? titleCase(a.member.item)} — {a.item.text}</li>}
                {a.mega && <li><StatusPill status={a.mega.status}>Mega</StatusPill> {a.mega.text}</li>}
                {a.moves.map((mv) => <li key={mv.move}><StatusPill status={mv.check.status}>{mv.name}</StatusPill> {mv.check.text}</li>)}
                {a.detailError && <li className="text-red-600">PokéAPI unavailable: {a.detailError}. Legality shown as unknown.</li>}
              </ul>
              <MemberEditor
                member={a.member as never}
                varieties={varieties}
                megas={megas}
                natures={Object.keys(NATURES)}
                items={items}
                game={team.game}
                canWrite={ctx.canWrite}
              />
            </details>
          );
        })}
      </section>

      {analyses.length > 0 && (
        <section className="card space-y-2">
          <h2 className="h2">Type matchups (defensive)</h2>
          <div className="-mx-4 overflow-x-auto px-4">
            <table className="w-full min-w-[480px] border-collapse text-center text-xs">
              <thead>
                <tr>
                  <th className="p-1 text-left">Attack</th>
                  {analyses.map((a) => <th key={a.member.id} className="max-w-16 truncate p-1">{a.label}</th>)}
                  <th className="p-1">Weak</th><th className="p-1">Resist</th><th className="p-1">Immune</th>
                </tr>
              </thead>
              <tbody>
                {defense.map((r) => (
                  <tr key={r.type} className="border-t border-border">
                    <td className="p-1 text-left"><TypeBadge type={r.type} small /></td>
                    {r.perMember.map((p, i) => <td key={i} className={`p-1 font-mono ${multClass(p.mult)}`}>{multLabel(p.mult)}</td>)}
                    <td className={`p-1 font-semibold ${r.weak >= 3 ? "text-red-600" : ""}`}>{r.weak || ""}</td>
                    <td className="p-1">{r.resist || ""}</td>
                    <td className="p-1">{r.immune || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted">
            Modeled abilities: {Object.keys(MODELED_ABILITIES).map((k) => catalog().abilities.get(k)?.name ?? k).join(", ")}. Mega types are used when the matching stone is held.
            {unmodeled.length > 0 && ` Not modeled: ${unmodeled.join(", ")}.`}
          </p>
          <p className="text-xs text-muted">Biggest gaps: {defense.filter((r) => r.weak >= 2 && r.resist + r.immune === 0).map((r) => titleCase(r.type)).join(", ") || "none"}{" "}· types: {TYPES.length}</p>
        </section>
      )}

      {analyses.length > 0 && (
        <section className="card space-y-2">
          <h2 className="h2">Compared with {save ? save.name : "a linked save"}</h2>
          {!save ? (
            <p className="muted">Link a {game.name} save above to see which members you already have.</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {analyses.map((a) => {
                const open = tasks.filter((t) => t.member_id === a.member.id && !t.done).length;
                return (
                  <li key={a.member.id} className="flex items-center gap-2 text-sm">
                    <StatusPill status={a.inSave?.stored ? "legal" : a.inSave?.caught ? "trade" : "illegal"}>{a.inSave?.stored ? "Stored" : a.inSave?.caught ? "Caught" : "Need"}</StatusPill>
                    <span className="flex-1 truncate">{a.label}</span>
                    <span className="text-xs text-muted">{open} open task{open === 1 ? "" : "s"}</span>
                    {!a.inSave?.caught && <CategoryTag category={a.acquisition.status === "direct" ? (a.acquisition.acquisitions[0]?.category ?? "unknown") : a.acquisition.status} />}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <section className="card space-y-2">
        <h2 className="h2">Training checklist</h2>
        <TrainingChecklist teamId={team.id} tasks={tasks} members={analyses.map((a) => ({ id: a.member.id, label: a.label }))} canWrite={ctx.canWrite} />
      </section>

      {analyses.length > 0 && (
        <section className="card space-y-2">
          <h2 className="h2">Pokémon Showdown export</h2>
          <ShowdownExport text={showdown} />
          <p className="text-xs text-muted">Mega Evolutions export as the base species holding its Mega Stone, as Showdown expects.</p>
        </section>
      )}
    </div>
  );
}
