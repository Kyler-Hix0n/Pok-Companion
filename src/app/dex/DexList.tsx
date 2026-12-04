"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ProgressToggles, type ProgressState } from "@/components/ProgressToggles";
import { PokemonImg } from "@/components/PokemonImg";
import { api, toast } from "@/lib/client";
import type { DexRow } from "@/lib/dexview";

const sprite = (id: number) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
const shinySprite = (id: number) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${id}.png`;

function RowEditor({ saveId, row, canWrite, onDone }: { saveId: number; row: DexRow; canWrite: boolean; onDone: () => void }) {
  const [box, setBox] = useState(row.box ?? "");
  const [slot, setSlot] = useState(row.slot ?? "");
  const [notes, setNotes] = useState(row.notes ?? "");
  const [trade, setTrade] = useState(row.trade_count);
  return (
    <form
      className="grid grid-cols-2 gap-2 border-t border-border p-2 sm:grid-cols-5"
      onSubmit={async (e) => {
        e.preventDefault();
        await api("POST", "/api/progress", { saveId, entry: row.entry, shiny: row.shiny, patch: { box, slot, notes, trade_count: trade } });
        Object.assign(row, { box: box || null, slot: slot || null, notes: notes || null, trade_count: trade });
        toast("Saved");
        onDone();
      }}
    >
      <label><span className="label">Box</span><input className="input" value={box} onChange={(e) => setBox(e.target.value)} disabled={!canWrite} /></label>
      <label><span className="label">Slot</span><input className="input" value={slot} onChange={(e) => setSlot(e.target.value)} disabled={!canWrite} /></label>
      <label className="col-span-2 sm:col-span-1"><span className="label">Notes</span><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} disabled={!canWrite} /></label>
      <label><span className="label">For trade</span><input className="input" type="number" min={0} max={99} value={trade} onChange={(e) => setTrade(Number(e.target.value))} disabled={!canWrite} /></label>
      <div className="flex items-end"><button className="btn btn-primary w-full" disabled={!canWrite}>Save</button></div>
    </form>
  );
}

export function DexList({ saveId, rows, canWrite, mode }: { saveId: number; rows: DexRow[]; canWrite: boolean; mode: string }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [, force] = useState(0);
  const [limit, setLimit] = useState(150);
  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase().replace(/^#/, "");
    if (!ql) return rows;
    return rows.filter((r) => r.label.toLowerCase().includes(ql) || String(r.number) === ql || String(r.speciesId) === ql);
  }, [rows, q]);

  return (
    <div className="space-y-2">
      <input className="input" type="search" placeholder="Filter this list by name or number…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter list" />
      <ul className="space-y-1.5">
        {filtered.slice(0, limit).map((r) => {
          const key = `${r.entry}|${r.shiny}`;
          return (
            <li key={key} className="card p-0">
              <div className="flex items-center gap-2 p-1.5 pr-2">
                <PokemonImg src={r.shiny ? shinySprite(r.pokemonId) : sprite(r.pokemonId)} alt={r.name} size={44} />
                <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(open === key ? null : key)} aria-expanded={open === key}>
                  <div className="text-[11px] text-muted">#{String(r.number).padStart(3, "0")}{r.box ? ` · ${r.box}${r.slot ? ` / ${r.slot}` : ""}` : ""}{r.trade_count ? ` · ${r.trade_count} for trade` : ""}</div>
                  <div className="truncate text-sm font-semibold">{r.label}</div>
                </button>
                <ProgressToggles
                  saveId={saveId}
                  entry={r.entry}
                  shiny={r.shiny}
                  size="sm"
                  disabled={!canWrite}
                  initial={{ seen: r.seen, caught: r.caught, stored: r.stored }}
                  onChange={(s: ProgressState) => { Object.assign(r, s); force((x) => x + 1); }}
                />
              </div>
              {open === key && (
                <>
                  <RowEditor saveId={saveId} row={r} canWrite={canWrite} onDone={() => setOpen(null)} />
                  <div className="px-2 pb-2 text-xs"><Link className="link" href={`/pokedex/${r.slug}`}>Open Pokédex entry →</Link></div>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {filtered.length > limit && <button className="btn w-full" onClick={() => setLimit((l) => l + 300)}>Show more ({filtered.length - limit})</button>}
      {!filtered.length && <p className="muted py-6 text-center">{mode === "forms" ? "No collectible forms in this dex." : "Nothing here — nice work!"}</p>}
    </div>
  );
}
