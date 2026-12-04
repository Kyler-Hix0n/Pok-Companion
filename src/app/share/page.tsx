import { pageContext } from "@/lib/session";
import { getMockClient, getShareConfig, lastRuns, lastSuccess, sheetsMode, TABS } from "@/lib/sheets/sync";
import { loadServiceAccount } from "@/lib/sheets/client";
import { listTeams } from "@/lib/teams";
import { GAMES } from "@/lib/games";
import { ShareForm } from "./ShareClient";

export const dynamic = "force-dynamic";

const ts = (s: string | null | undefined) => (s ? new Date(s.replace(" ", "T") + "Z").toLocaleString() : "—");

export default async function SharePage() {
  const ctx = await pageContext();
  const mode = sheetsMode();
  const sa = mode === "google" ? loadServiceAccount() : null;
  const cfg = getShareConfig();
  const last = lastSuccess();
  const runs = lastRuns(5);
  const mock = mode === "mock" ? getMockClient().state : null;

  return (
    <div className="space-y-4">
      <h1 className="h1">Share with friends</h1>
      <section className={`card space-y-2 ${mode === "mock" ? "border-amber-400" : "border-emerald-500"}`}>
        {mode === "google" ? (
          <>
            <p className="font-semibold">Google Sheets connected (service account)</p>
            <p className="muted">
              Share your spreadsheet with <code className="rounded bg-background px-1">{sa?.client_email}</code> as an <b>Editor</b>. You control who else can view it in Google Sheets.
            </p>
          </>
        ) : (
          <>
            <p className="font-semibold">Demo mode — no Google credentials configured</p>
            <p className="muted">
              Syncs go to a local mock spreadsheet so you can try the flow. Set <code>GOOGLE_SERVICE_ACCOUNT_JSON</code> (see README) to publish to a real Google Sheet. CSV export always works.
            </p>
          </>
        )}
        <p className="text-sm">
          One-way, on-demand: the app is the source of truth. Tabs <b>{Object.values(TABS).join(", ")}</b> are regenerated on each sync using stable Row IDs, so re-syncing updates rows instead of duplicating them. Other tabs are never touched.
        </p>
        <p className="text-sm">
          Last successful sync: <b>{last ? ts(last.finished_at) : "never"}</b>
        </p>
      </section>

      <ShareForm
        cfg={cfg}
        mode={mode}
        canWrite={ctx.canWrite}
        tabs={Object.entries(TABS).map(([key, title]) => ({ key, title }))}
        saves={ctx.saves.map((s) => ({ id: s.id, label: `${GAMES[s.game].short} · ${s.name}` }))}
        teams={listTeams().map((t) => ({ id: t.id, label: `${GAMES[t.game].short} · ${t.name}` }))}
      />

      <section className="card space-y-2">
        <h2 className="h2">Recent syncs</h2>
        {runs.length === 0 ? <p className="muted">No syncs yet.</p> : (
          <ul className="space-y-1 text-sm">
            {runs.map((r) => (
              <li key={r.id} className="flex flex-wrap gap-2">
                <span className={r.status === "ok" ? "text-emerald-600" : r.status === "error" ? "text-red-600" : "text-muted"}>{r.status.toUpperCase()}</span>
                <span className="text-muted">{ts(r.started_at)} · {r.target}</span>
                <span className="w-full text-xs">
                  {r.message}
                  {r.stats && ` — ${JSON.parse(r.stats).map((x: any) => `${x.tab}: ${x.rows} rows, +${x.added} ~${x.updated} −${x.removed}`).join("; ")}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {mock && (
        <section className="card space-y-2">
          <h2 className="h2">Mock spreadsheet preview</h2>
          {mock.tabs.map((t) => (
            <details key={t.title}>
              <summary className="cursor-pointer text-sm font-semibold">{t.title} <span className="font-normal text-muted">({t.rows.length} rows)</span></summary>
              <div className="mt-1 max-h-64 overflow-auto">
                <table className="text-xs">
                  <tbody>
                    {t.rows.slice(0, 15).map((r, i) => (
                      <tr key={i} className="border-t border-border">{r.map((c, j) => <td key={j} className="whitespace-nowrap px-1">{c}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
