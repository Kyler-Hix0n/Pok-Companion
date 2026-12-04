"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { SaveOption } from "@/components/SaveSwitcher";

export function NewTeamForm({ saves, defaultGame, defaultSave, canWrite }: { saves: SaveOption[]; defaultGame: string; defaultSave: number | null; canWrite: boolean }) {
  const router = useRouter();
  const [game, setGame] = useState(defaultGame);
  const [name, setName] = useState("");
  const [saveId, setSaveId] = useState<string>(defaultSave && saves.find((s) => s.id === defaultSave)?.game === defaultGame ? String(defaultSave) : "");
  const gameSaves = saves.filter((s) => s.game === game);
  return (
    <form
      className="card space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const t = await api("POST", "/api/teams", { name, game, save_id: saveId ? Number(saveId) : null });
        router.push(`/teams/${t.id}`);
      }}
    >
      <h2 className="h2">New team</h2>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Game">
        {[["y", "Pokémon Y"], ["sword", "Sword"], ["shield", "Shield"]].map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={game === k} className={`btn ${game === k ? "btn-primary" : ""}`} onClick={() => { setGame(k); setSaveId(""); }}>{label}</button>
        ))}
      </div>
      <label className="block"><span className="label">Team name</span><input className="input" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="block"><span className="label">Linked save (optional)</span>
        <select className="input" value={saveId} onChange={(e) => setSaveId(e.target.value)}>
          <option value="">No linked save</option>
          {gameSaves.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <button className="btn btn-primary w-full" disabled={!canWrite}>Create team</button>
    </form>
  );
}
