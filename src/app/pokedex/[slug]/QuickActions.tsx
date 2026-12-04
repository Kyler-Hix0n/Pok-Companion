"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, toast } from "@/lib/client";
import { ProgressToggles, type ProgressState } from "@/components/ProgressToggles";

export function QuickActions({
  save, entry, initial, notes, teams, pokemon, canWrite, gameKey,
}: {
  save: { id: number; name: string; gameName: string } | null;
  entry: string;
  initial: ProgressState & { box: string | null; slot: string | null; trade_count: number };
  notes: string | null;
  teams: { id: number; name: string; size: number }[];
  pokemon: string;
  canWrite: boolean;
  gameKey: string | null;
}) {
  const [box, setBox] = useState(initial.box ?? "");
  const [slot, setSlot] = useState(initial.slot ?? "");
  const [trade, setTrade] = useState(initial.trade_count);
  const [team, setTeam] = useState(teams[0]?.id ? String(teams[0].id) : "new");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  if (!save)
    return (
      <div className="card">
        <p className="muted">
          <Link href="/saves" className="link">Create a game save</Link> to track progress and build teams.
        </p>
      </div>
    );

  async function saveNotes() {
    await api("POST", "/api/progress", { saveId: save!.id, entry, patch: { box, slot, trade_count: trade } });
    toast("Saved box / slot");
  }

  async function addToTeam() {
    setBusy(true);
    try {
      let teamId = Number(team);
      if (team === "new") {
        const t = await api("POST", "/api/teams", { name: `${save!.gameName} team`, game: gameKey, save_id: save!.id });
        teamId = t.id;
      }
      await api("POST", `/api/teams/${teamId}/members`, { pokemon });
      toast("Added to team");
      router.push(`/teams/${teamId}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="h2">Quick actions</h2>
        <span className="truncate text-xs text-muted">{save.gameName} · {save.name}</span>
      </div>
      <ProgressToggles saveId={save.id} entry={entry} initial={initial} disabled={!canWrite} />
      <div className="grid grid-cols-3 gap-2">
        <label><span className="label">Box</span><input className="input" value={box} onChange={(e) => setBox(e.target.value)} disabled={!canWrite} /></label>
        <label><span className="label">Slot</span><input className="input" value={slot} onChange={(e) => setSlot(e.target.value)} disabled={!canWrite} /></label>
        <label><span className="label">For trade</span><input className="input" type="number" min={0} value={trade} onChange={(e) => setTrade(Number(e.target.value))} disabled={!canWrite} /></label>
      </div>
      {notes && <p className="muted">Note: {notes}</p>}
      <button className="btn w-full" onClick={saveNotes} disabled={!canWrite}>Save box / slot / trade count</button>
      <div className="flex gap-2 border-t border-border pt-3">
        <select className="input" value={team} onChange={(e) => setTeam(e.target.value)} aria-label="Team" disabled={!canWrite}>
          {teams.map((t) => <option key={t.id} value={t.id} disabled={t.size >= 6}>{t.name} ({t.size}/6)</option>)}
          <option value="new">+ New {save.gameName} team</option>
        </select>
        <button className="btn btn-primary shrink-0" onClick={addToTeam} disabled={!canWrite || busy}>Add to Team</button>
      </div>
    </div>
  );
}
