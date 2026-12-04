"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { IndexRow } from "@/lib/pokedex-index";
import { TypeBadge } from "@/components/ui";
import { PokemonImg } from "@/components/PokemonImg";

const TYPES = ["normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground", "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy"];
const sprite = (id: number) => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;

const AVAIL: Record<string, { label: string; test: (r: IndexRow) => boolean }> = {
  kalos: { label: "In Kalos Dex", test: (r) => r.dex.kalos },
  galar: { label: "In Galar / DLC Dex", test: (r) => r.dex.galar },
  y: { label: "Obtainable in Y", test: (r) => r.ob.y },
  sword: { label: "Obtainable in Sword", test: (r) => r.ob.sword },
  shield: { label: "Obtainable in Shield", test: (r) => r.ob.shield },
};

export function PokedexSearch({ rows, total }: { rows: IndexRow[]; total: number }) {
  const sp = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [type, setType] = useState(sp.get("type") ?? "");
  const [gen, setGen] = useState(sp.get("gen") ?? "");
  const [avail, setAvail] = useState(sp.get("avail") ?? "");
  const [limit, setLimit] = useState(60);

  const results = useMemo(() => {
    const ql = q.trim().toLowerCase().replace(/^#/, "");
    const num = /^\d+$/.test(ql) ? Number(ql) : null;
    const out: { row: IndexRow; form?: IndexRow["forms"][number] }[] = [];
    for (const r of rows) {
      if (gen && r.gen !== Number(gen)) continue;
      if (avail && !AVAIL[avail]?.test(r)) continue;
      if (!ql) {
        if (!type || r.types.includes(type)) out.push({ row: r });
        continue;
      }
      if (num !== null) {
        if (r.id === num && (!type || r.types.includes(type))) out.push({ row: r });
        continue;
      }
      const nameHit = r.name.toLowerCase().includes(ql) || r.slug.includes(ql.replace(/\s+/g, "-"));
      if (nameHit && (!type || r.types.includes(type))) out.push({ row: r });
      // Form hit: every word matches, and at least one word is specific to the form ("alola", "mega"…).
      const words = ql.split(/\s+/);
      for (const f of r.forms) {
        const hay = `${r.name} ${f.label} ${f.slug}`.toLowerCase();
        const formHit = words.every((w) => hay.includes(w)) && words.some((w) => f.label.includes(w) && !r.name.toLowerCase().includes(w));
        if (formHit && (!type || f.types.includes(type))) out.push({ row: r, form: f });
      }
    }
    return out;
  }, [rows, q, type, gen, avail]);

  const sync = (next: Record<string, string>) => {
    const p = new URLSearchParams({ q, type, gen, avail, ...next });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    router.replace(`/pokedex?${p}`, { scroll: false });
  };

  return (
    <div className="space-y-3">
      <div className="card space-y-2">
        <input
          className="input text-lg"
          type="search"
          autoFocus
          placeholder="Name, #number or form (e.g. 25, mr mime, alola, mega)"
          value={q}
          onChange={(e) => { setQ(e.target.value); setLimit(60); sync({ q: e.target.value }); }}
          aria-label="Search the Pokédex"
        />
        <div className="grid grid-cols-3 gap-2">
          <select className="input" value={type} onChange={(e) => { setType(e.target.value); sync({ type: e.target.value }); }} aria-label="Type">
            <option value="">All types</option>
            {TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
          </select>
          <select className="input" value={gen} onChange={(e) => { setGen(e.target.value); sync({ gen: e.target.value }); }} aria-label="Generation">
            <option value="">All gens</option>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((g) => <option key={g} value={g}>Gen {g}</option>)}
          </select>
          <select className="input" value={avail} onChange={(e) => { setAvail(e.target.value); sync({ avail: e.target.value }); }} aria-label="Game availability">
            <option value="">Any game</option>
            {Object.entries(AVAIL).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
        <p className="muted">
          {results.length} of {total} species{avail ? " · availability = confirmed by encounter, evolution or breeding data" : ""}
        </p>
      </div>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {results.slice(0, limit).map(({ row, form }) => (
          <li key={row.slug + (form?.slug ?? "")}>
            <Link href={`/pokedex/${row.slug}${form ? `?form=${form.slug}` : ""}`} className="card flex items-center gap-3 p-2 hover:border-accent">
              <PokemonImg src={sprite(form?.id ?? row.pokemonId)} alt={row.name} size={56} />
              <div className="min-w-0">
                <div className="text-xs text-muted">#{String(row.id).padStart(4, "0")} · Gen {row.gen}</div>
                <div className="truncate font-semibold">
                  {row.name}
                  {form && <span className="font-normal text-muted"> ({form.label})</span>}
                </div>
                <div className="mt-0.5 flex gap-1">{(form?.types ?? row.types).map((t) => <TypeBadge key={t} type={t} small />)}</div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {results.length > limit && (
        <button className="btn w-full" onClick={() => setLimit((l) => l + 120)}>
          Show more ({results.length - limit} remaining)
        </button>
      )}
    </div>
  );
}
