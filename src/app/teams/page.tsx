import Link from "next/link";
import { pageContext } from "@/lib/session";
import { listTeams } from "@/lib/teams";
import { getSave } from "@/lib/progress";
import { catalog, spriteUrl } from "@/lib/catalog";
import { GAMES } from "@/lib/games";
import { PokemonImg } from "@/components/PokemonImg";
import { NewTeamForm } from "./NewTeamForm";

export const dynamic = "force-dynamic";

export default async function TeamsPage() {
  const ctx = await pageContext();
  const teams = listTeams();
  return (
    <div className="space-y-4">
      <h1 className="h1">Team Builder</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <NewTeamForm saves={ctx.saveOptions} defaultGame={ctx.active?.game ?? "y"} defaultSave={ctx.active?.id ?? null} canWrite={ctx.canWrite} />
        {teams.map((t) => {
          const save = t.save_id ? getSave(t.save_id) : null;
          return (
            <Link key={t.id} href={`/teams/${t.id}`} className="card block space-y-2 hover:border-accent" style={{ borderTop: `4px solid ${GAMES[t.game].accent}` }}>
              <div className="text-xs font-semibold uppercase text-muted">{GAMES[t.game].name}{save ? ` · ${save.name}` : " · no linked save"}</div>
              <div className="text-lg font-semibold">{t.name}</div>
              <div className="flex gap-1">
                {Array.from({ length: 6 }).map((_, i) => {
                  const m = t.members[i];
                  const v = m ? catalog().varietyBySlug.get(m.pokemon) : undefined;
                  return m && v ? <PokemonImg key={i} src={spriteUrl(v.id)} alt={m.pokemon} size={44} /> : <div key={i} className="h-11 w-11 rounded-lg border border-dashed border-border" />;
                })}
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
