"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";

export function AreasManager({ saveId, locations, unlocked, canWrite }: { saveId: number; locations: { slug: string; name: string; dlc?: string }[]; unlocked: string[]; canWrite: boolean }) {
  const router = useRouter();
  const [set, setSet] = useState(new Set(unlocked));
  const [q, setQ] = useState("");
  const update = async (slugs: string[], value: boolean) => {
    const r = await api<string[]>("PUT", `/api/saves/${saveId}/areas`, { locations: slugs, unlocked: value });
    setSet(new Set(r));
    router.refresh();
  };
  const shown = locations.filter((l) => l.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <details id="areas" className="card" open={unlocked.length === 0}>
      <summary className="cursor-pointer font-semibold">Unlocked areas ({set.size}/{locations.length})</summary>
      <p className="muted mt-1">Mark the routes and areas you&apos;ve reached. “Catchable Now” uses these.</p>
      <div className="mt-2 flex gap-2">
        <input className="input" placeholder="Filter areas…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn btn-sm shrink-0" disabled={!canWrite} onClick={() => update(shown.map((l) => l.slug), true)}>All</button>
        <button className="btn btn-sm shrink-0" disabled={!canWrite} onClick={() => update(shown.map((l) => l.slug), false)}>None</button>
      </div>
      <ul className="mt-2 grid max-h-80 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((l) => (
          <li key={l.slug}>
            <label className="flex min-h-10 items-center gap-2 rounded px-1 text-sm hover:bg-background">
              <input type="checkbox" className="h-5 w-5" checked={set.has(l.slug)} disabled={!canWrite} onChange={(e) => update([l.slug], e.target.checked)} />
              {l.name}
              {l.dlc && <span className="chip">{l.dlc === "ioa" ? "IoA" : "CT"}</span>}
            </label>
          </li>
        ))}
      </ul>
    </details>
  );
}
