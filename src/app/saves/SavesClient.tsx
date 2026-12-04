"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, toast } from "@/lib/client";

interface SaveRow {
  id: number; game: string; gameName: string; name: string; dlc_ioa: number; dlc_ct: number; postgame: number; hasDlc: boolean; active: boolean;
  summary: { key: string; label: string; locked: boolean; total: number; seen: number; caught: number; stored: number; pctCaught: number }[];
}

export function NewSaveForm({ canWrite }: { canWrite: boolean }) {
  const router = useRouter();
  const [game, setGame] = useState("y");
  const [name, setName] = useState("");
  const [ioa, setIoa] = useState(false);
  const [ct, setCt] = useState(false);
  const hasDlc = game !== "y";
  return (
    <form
      className="card space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const s = await api("POST", "/api/saves", { game, name, dlc_ioa: ioa, dlc_ct: ct });
        await api("POST", "/api/saves/active", { id: s.id });
        toast(`Created “${s.name}” and made it active`);
        setName("");
        router.refresh();
      }}
    >
      <h2 className="h2">New save</h2>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Game">
        {[["y", "Pokémon Y"], ["sword", "Sword"], ["shield", "Shield"]].map(([k, label]) => (
          <button type="button" key={k} role="radio" aria-checked={game === k} onClick={() => setGame(k)} className={`btn ${game === k ? "btn-primary" : ""}`}>
            {label}
          </button>
        ))}
      </div>
      <label className="block">
        <span className="label">Save name</span>
        <input className="input" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Nuzlocke, Living Dex #2" />
      </label>
      {hasDlc && (
        <fieldset className="flex flex-wrap gap-4 text-sm">
          <legend className="label">DLC owned</legend>
          <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={ioa} onChange={(e) => setIoa(e.target.checked)} /> The Isle of Armor</label>
          <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={ct} onChange={(e) => setCt(e.target.checked)} /> The Crown Tundra</label>
        </fieldset>
      )}
      <button className="btn btn-primary w-full" disabled={!canWrite}>Create save</button>
    </form>
  );
}

export function SaveCard({ save, canWrite }: { save: SaveRow; canWrite: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(save.name);
  const patch = async (p: Record<string, unknown>) => {
    await api("PATCH", `/api/saves/${save.id}`, p);
    router.refresh();
  };
  return (
    <div className={`card space-y-3 ${save.active ? "ring-2 ring-accent" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase text-muted">{save.gameName}</div>
          {editing ? (
            <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); await patch({ name }); setEditing(false); }}>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
              <button className="btn">Save</button>
            </form>
          ) : (
            <h3 className="truncate text-lg font-semibold">{save.name}</h3>
          )}
        </div>
        {save.active ? (
          <span className="chip border-accent text-accent">Active</span>
        ) : (
          <button className="btn btn-sm" disabled={!canWrite} onClick={async () => { await api("POST", "/api/saves/active", { id: save.id }); router.refresh(); }}>
            Make active
          </button>
        )}
      </div>
      <ul className="space-y-1 text-sm">
        {save.summary.map((d) => (
          <li key={d.key} className="flex items-center justify-between gap-2">
            <span className={d.locked ? "text-muted line-through" : ""}>{d.label}</span>
            {d.locked ? <span className="text-xs text-muted">DLC not owned</span> : <span className="font-mono text-xs">{d.caught}/{d.total} caught · {d.stored} stored</span>}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3 text-sm">
        {save.hasDlc && (
          <>
            <label className="flex items-center gap-1.5"><input type="checkbox" className="h-5 w-5" checked={!!save.dlc_ioa} disabled={!canWrite} onChange={(e) => patch({ dlc_ioa: e.target.checked })} /> Isle of Armor</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" className="h-5 w-5" checked={!!save.dlc_ct} disabled={!canWrite} onChange={(e) => patch({ dlc_ct: e.target.checked })} /> Crown Tundra</label>
          </>
        )}
        <label className="flex items-center gap-1.5"><input type="checkbox" className="h-5 w-5" checked={!!save.postgame} disabled={!canWrite} onChange={(e) => patch({ postgame: e.target.checked })} /> Beat the Champion</label>
      </div>
      <div className="flex gap-2 border-t border-border pt-3">
        <button className="btn btn-sm" disabled={!canWrite} onClick={() => setEditing((x) => !x)}>Rename</button>
        <a className="btn btn-sm" href={`/catch?save=${save.id}#areas`}>Unlocked areas</a>
        <button
          className="btn btn-sm ml-auto text-red-600"
          disabled={!canWrite}
          onClick={async () => {
            if (prompt(`Type the save name to delete “${save.name}” and all its progress`) !== save.name) return;
            await api("DELETE", `/api/saves/${save.id}`);
            router.refresh();
          }}
        >
          Delete
        </button>
      </div>
    </div>
  );
}
