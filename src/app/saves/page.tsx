import { pageContext } from "@/lib/session";
import { saveSummary } from "@/lib/progress";
import { GAMES } from "@/lib/games";
import { NewSaveForm, SaveCard } from "./SavesClient";

export const dynamic = "force-dynamic";

export default async function SavesPage() {
  const ctx = await pageContext();
  const rows = ctx.saves.map((s) => ({
    ...s,
    gameName: GAMES[s.game].name,
    hasDlc: GAMES[s.game].hasDlc,
    active: s.id === ctx.active?.id,
    summary: saveSummary(s).map((d) => ({ key: d.dex.key, label: d.dex.label, locked: d.dex.locked, ...d.stats })),
  }));
  return (
    <div className="space-y-4">
      <h1 className="h1">Game saves</h1>
      <p className="muted">Each save has its own independent progress. The active save drives the Living Dex, Catch Next and quick actions.</p>
      <div className="grid gap-4 md:grid-cols-2">
        <NewSaveForm canWrite={ctx.canWrite} />
        {rows.map((s) => <SaveCard key={s.id} save={s} canWrite={ctx.canWrite} />)}
      </div>
    </div>
  );
}
