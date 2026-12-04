"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, toast } from "@/lib/client";

interface Cfg { spreadsheetId: string; saveIds: number[]; teamIds: number[]; tabs: string[] }

export function ShareForm({
  cfg, saves, teams, tabs, mode, canWrite,
}: {
  cfg: Cfg; saves: { id: number; label: string }[]; teams: { id: number; label: string }[]; tabs: { key: string; title: string }[];
  mode: "google" | "mock"; canWrite: boolean;
}) {
  const router = useRouter();
  const [c, setC] = useState(cfg);
  const [busy, setBusy] = useState(false);
  const toggle = (k: "saveIds" | "teamIds" | "tabs", v: number | string) =>
    setC((x) => ({ ...x, [k]: (x[k] as (number | string)[]).includes(v) ? (x[k] as (number | string)[]).filter((y) => y !== v) : [...(x[k] as (number | string)[]), v] }));

  const saveCfg = async () => api("PUT", "/api/sheets/config", c);
  const qs = (k: "saves" | "teams") => `${k}=${(k === "saves" ? c.saveIds : c.teamIds).join(",")}`;

  return (
    <div className="space-y-4">
      <section className="card space-y-3">
        {mode === "google" && (
          <label className="block">
            <span className="label">Spreadsheet ID or URL</span>
            <input className="input font-mono" value={c.spreadsheetId} onChange={(e) => setC({ ...c, spreadsheetId: e.target.value })} placeholder="https://docs.google.com/spreadsheets/d/…" disabled={!canWrite} />
          </label>
        )}
        <fieldset>
          <legend className="label">Saves to share (Dex Progress + Trade List)</legend>
          <div className="grid gap-1 sm:grid-cols-2">
            {saves.map((s) => (
              <label key={s.id} className="flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" className="h-5 w-5" checked={c.saveIds.includes(s.id)} onChange={() => toggle("saveIds", s.id)} disabled={!canWrite} /> {s.label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="label">Teams to share (Training)</legend>
          <div className="grid gap-1 sm:grid-cols-2">
            {teams.map((t) => (
              <label key={t.id} className="flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" className="h-5 w-5" checked={c.teamIds.includes(t.id)} onChange={() => toggle("teamIds", t.id)} disabled={!canWrite} /> {t.label}
              </label>
            ))}
            {!teams.length && <p className="muted">No teams yet.</p>}
          </div>
        </fieldset>
        <fieldset>
          <legend className="label">Tabs</legend>
          <div className="flex flex-wrap gap-4">
            {tabs.map((t) => (
              <label key={t.key} className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="h-5 w-5" checked={c.tabs.includes(t.key)} onChange={() => toggle("tabs", t.key)} disabled={!canWrite} /> {t.title}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <button className="btn" disabled={!canWrite} onClick={async () => { await saveCfg(); toast("Sharing settings saved"); router.refresh(); }}>Save settings</button>
          <button
            className="btn btn-primary flex-1"
            disabled={!canWrite || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await saveCfg();
                const r = await fetch("/api/sheets/sync", { method: "POST" }).then((x) => x.json());
                if (r.ok) toast(`Synced ${r.results.map((x: any) => `${x.tab}: ${x.rows} rows (+${x.added} / ~${x.updated} / −${x.removed})`).join(" · ")}`);
                else toast(`Sync failed: ${r.error}`, "error");
                router.refresh();
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Syncing…" : mode === "google" ? "Sync to Google Sheets" : "Sync to Google Sheets (demo mock)"}
          </button>
        </div>
      </section>

      <section className="card space-y-2">
        <h2 className="h2">CSV export</h2>
        <p className="muted">Works without Google credentials. Uses the selections above (save settings first).</p>
        <div className="flex flex-wrap gap-2">
          <a className="btn" href={`/api/export/dex.csv?${qs("saves")}`}>Dex Progress.csv</a>
          <a className="btn" href={`/api/export/training.csv?${qs("teams")}`}>Training.csv</a>
          <a className="btn" href={`/api/export/trade.csv?${qs("saves")}`}>Trade List.csv</a>
        </div>
      </section>
    </div>
  );
}
