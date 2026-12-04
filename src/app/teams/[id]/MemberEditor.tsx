"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, toast } from "@/lib/client";

const STATS = ["hp", "atk", "def", "spa", "spd", "spe"] as const;
const LABEL: Record<string, string> = { hp: "HP", atk: "Atk", def: "Def", spa: "SpA", spd: "SpD", spe: "Spe" };

export interface EditorMember {
  id: number; pokemon: string; mega: string | null; nickname: string | null; level: number | null; ability: string | null; item: string | null;
  nature: string | null; evs: Record<string, number>; ivs: Record<string, number>; moves: string[]; notes: string | null; shiny: number; gender: string | null;
}

export function MemberEditor({
  member, varieties, megas, natures, items, game, canWrite,
}: {
  member: EditorMember; varieties: { slug: string; label: string }[]; megas: { slug: string; label: string }[]; natures: string[];
  items: { slug: string; name: string }[]; game: string; canWrite: boolean;
}) {
  const router = useRouter();
  const [m, setM] = useState(member);
  const [opts, setOpts] = useState<{ abilities: { slug: string; name: string; hidden: boolean }[]; moves: { slug: string; name: string; how: string }[]; error?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/api/pokemon/${m.pokemon}?game=${game}`)
      .then(async (r) => {
        const d = await r.json();
        if (!alive) return;
        setOpts(r.ok ? { abilities: d.abilities, moves: d.moves } : { abilities: [], moves: [], error: d.error ?? "Provider unavailable" });
      })
      .catch(() => alive && setOpts({ abilities: [], moves: [], error: "Provider unavailable" }));
    return () => { alive = false; };
  }, [m.pokemon, game]);

  const set = <K extends keyof EditorMember>(k: K, v: EditorMember[K]) => setM((x) => ({ ...x, [k]: v }));
  const evTotal = STATS.reduce((a, s) => a + (Number(m.evs[s]) || 0), 0);
  const moveName = (slug: string) => opts?.moves.find((x) => x.slug === slug)?.name ?? slug;

  async function save() {
    setBusy(true);
    try {
      await api("PATCH", `/api/members/${m.id}`, { ...m, moves: m.moves.filter(Boolean) });
      toast("Member saved");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 border-t border-border pt-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label><span className="label">Form</span>
          <select className="input" value={m.pokemon} onChange={(e) => set("pokemon", e.target.value)} disabled={!canWrite}>
            {varieties.map((v) => <option key={v.slug} value={v.slug}>{v.label}</option>)}
          </select>
        </label>
        {megas.length > 0 && (
          <label><span className="label">Mega Evolution</span>
            <select className="input" value={m.mega ?? ""} onChange={(e) => set("mega", e.target.value || null)} disabled={!canWrite}>
              <option value="">None</option>
              {megas.map((v) => <option key={v.slug} value={v.slug}>{v.label}</option>)}
            </select>
          </label>
        )}
        <label><span className="label">Nickname</span><input className="input" maxLength={12} value={m.nickname ?? ""} onChange={(e) => set("nickname", e.target.value)} disabled={!canWrite} /></label>
        <label><span className="label">Level</span><input className="input" type="number" min={1} max={100} value={m.level ?? ""} onChange={(e) => set("level", e.target.value ? Number(e.target.value) : null)} disabled={!canWrite} /></label>
        <label><span className="label">Ability</span>
          <select className="input" value={m.ability ?? ""} onChange={(e) => set("ability", e.target.value || null)} disabled={!canWrite}>
            <option value="">—</option>
            {m.ability && !opts?.abilities.some((a) => a.slug === m.ability) && <option value={m.ability}>{m.ability}</option>}
            {opts?.abilities.map((a) => <option key={a.slug} value={a.slug}>{a.name}{a.hidden ? " (Hidden)" : ""}</option>)}
          </select>
        </label>
        <label><span className="label">Held item</span>
          <input className="input" list={`items-${m.id}`} value={m.item ?? ""} onChange={(e) => set("item", e.target.value.trim().toLowerCase().replace(/\s+/g, "-") || null)} disabled={!canWrite} placeholder="e.g. leftovers" />
          <datalist id={`items-${m.id}`}>{items.map((i) => <option key={i.slug} value={i.slug}>{i.name}</option>)}</datalist>
        </label>
        <label><span className="label">Nature</span>
          <select className="input" value={m.nature ?? ""} onChange={(e) => set("nature", e.target.value || null)} disabled={!canWrite}>
            <option value="">—</option>
            {natures.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label><span className="label">Gender</span>
          <select className="input" value={m.gender ?? ""} onChange={(e) => set("gender", e.target.value || null)} disabled={!canWrite}>
            <option value="">—</option><option value="M">Male</option><option value="F">Female</option>
          </select>
        </label>
      </div>

      <fieldset>
        <legend className="label">Moves {opts?.error ? <span className="normal-case text-red-600">— learnset unavailable: {opts.error}</span> : opts ? <span className="normal-case">({opts.moves.length} learnable in this game)</span> : "(loading…)"}</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i}>
              <input
                className="input"
                list={`moves-${m.id}`}
                value={m.moves[i] ?? ""}
                disabled={!canWrite}
                placeholder={`Move ${i + 1}`}
                onChange={(e) => { const mv = [...m.moves]; mv[i] = e.target.value.trim().toLowerCase().replace(/\s+/g, "-"); set("moves", mv); }}
              />
              {m.moves[i] && <div className="pl-1 text-[11px] text-muted">{moveName(m.moves[i])} · {opts?.moves.find((x) => x.slug === m.moves[i])?.how ?? "not in learnset"}</div>}
            </div>
          ))}
        </div>
        <datalist id={`moves-${m.id}`}>{opts?.moves.map((mv) => <option key={mv.slug} value={mv.slug}>{mv.name} — {mv.how}</option>)}</datalist>
      </fieldset>

      <fieldset>
        <legend className="label">EVs ({evTotal}/510) and IVs</legend>
        <div className="grid grid-cols-6 gap-1 text-center text-xs">
          {STATS.map((s) => <div key={s} className="font-semibold text-muted">{LABEL[s]}</div>)}
          {STATS.map((s) => <input key={`ev-${s}`} aria-label={`${LABEL[s]} EVs`} className="input px-1 text-center" type="number" min={0} max={252} value={m.evs[s] ?? ""} onChange={(e) => set("evs", { ...m.evs, [s]: Number(e.target.value) })} disabled={!canWrite} />)}
          {STATS.map((s) => <input key={`iv-${s}`} aria-label={`${LABEL[s]} IVs`} className="input px-1 text-center" type="number" min={0} max={31} placeholder="31" value={m.ivs[s] ?? ""} onChange={(e) => set("ivs", { ...m.ivs, [s]: e.target.value === "" ? (undefined as unknown as number) : Number(e.target.value) })} disabled={!canWrite} />)}
        </div>
        {evTotal > 510 && <p className="text-xs text-red-600">EV total exceeds 510.</p>}
      </fieldset>

      <label className="block"><span className="label">Notes</span><textarea className="input" rows={2} value={m.notes ?? ""} onChange={(e) => set("notes", e.target.value)} disabled={!canWrite} /></label>

      <div className="flex gap-2">
        <button className="btn btn-primary flex-1" onClick={save} disabled={!canWrite || busy || evTotal > 510}>Save member</button>
        <button
          className="btn text-red-600"
          disabled={!canWrite}
          onClick={async () => { if (!confirm("Remove this member?")) return; await api("DELETE", `/api/members/${m.id}`); router.refresh(); }}
        >
          Remove
        </button>
      </div>
    </div>
  );
}
