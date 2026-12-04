"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, toast } from "@/lib/client";

export function AddMember({ teamId, options, full, canWrite }: { teamId: number; options: { slug: string; label: string }[]; full: boolean; canWrite: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const submit = async () => {
    const hit = options.find((o) => o.label.toLowerCase() === q.trim().toLowerCase() || o.slug === q.trim().toLowerCase());
    if (!hit) return toast("Pick a Pokémon from the list", "error");
    await api("POST", `/api/teams/${teamId}/members`, { pokemon: hit.slug });
    setQ("");
    router.refresh();
  };
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <input className="input" list="species-options" value={q} onChange={(e) => setQ(e.target.value)} placeholder={full ? "Team is full (6/6)" : "Add a Pokémon…"} disabled={full || !canWrite} aria-label="Add a Pokémon" />
      <datalist id="species-options">{options.map((o) => <option key={o.slug} value={o.label} />)}</datalist>
      <button className="btn btn-primary shrink-0" disabled={full || !canWrite}>Add</button>
    </form>
  );
}

export function TeamSettings({ team, saves, canWrite }: { team: { id: number; name: string; save_id: number | null }; saves: { id: number; name: string }[]; canWrite: boolean }) {
  const router = useRouter();
  const [name, setName] = useState(team.name);
  return (
    <div className="flex flex-wrap gap-2">
      <input className="input flex-1" value={name} onChange={(e) => setName(e.target.value)} onBlur={async () => { if (name !== team.name) { await api("PATCH", `/api/teams/${team.id}`, { name }); router.refresh(); } }} disabled={!canWrite} aria-label="Team name" />
      <select
        className="input w-auto"
        value={team.save_id ?? ""}
        disabled={!canWrite}
        aria-label="Linked save"
        onChange={async (e) => { await api("PATCH", `/api/teams/${team.id}`, { save_id: e.target.value ? Number(e.target.value) : null }); router.refresh(); }}
      >
        <option value="">No linked save</option>
        {saves.map((s) => <option key={s.id} value={s.id}>Save: {s.name}</option>)}
      </select>
      <button
        className="btn text-red-600"
        disabled={!canWrite}
        onClick={async () => { if (!confirm(`Delete team “${team.name}”?`)) return; await api("DELETE", `/api/teams/${team.id}`); router.push("/teams"); }}
      >
        Delete
      </button>
    </div>
  );
}

export interface TaskRow { id: number; member_id: number | null; label: string; detail: string | null; done: number; custom: number; kind: string }

export function TrainingChecklist({ teamId, tasks, members, canWrite }: { teamId: number; tasks: TaskRow[]; members: { id: number; label: string }[]; canWrite: boolean }) {
  const router = useRouter();
  const [list, setList] = useState(tasks);
  const [busy, setBusy] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newMember, setNewMember] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState("");

  const groups = [...members.map((m) => ({ id: m.id as number | null, label: m.label })), { id: null, label: "Team" }];
  const done = list.filter((t) => t.done).length;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <button
          className="btn btn-primary"
          disabled={!canWrite || busy}
          onClick={async () => {
            setBusy(true);
            try {
              const t = await api<TaskRow[]>("POST", `/api/teams/${teamId}/training`);
              setList(t);
              toast("Checklist refreshed — your check-offs were kept");
              router.refresh();
            } finally {
              setBusy(false);
            }
          }}
        >
          {list.length ? "Refresh checklist" : "Generate training checklist"}
        </button>
        {list.length > 0 && <span className="text-sm text-muted">{done}/{list.length} done</span>}
      </div>
      {groups.map((g) => {
        const items = list.filter((t) => t.member_id === g.id);
        if (!items.length) return null;
        return (
          <div key={g.id ?? "team"}>
            <h3 className="mb-1 text-sm font-semibold">{g.label}</h3>
            <ul className="space-y-1">
              {items.map((t) => (
                <li key={t.id} className="flex items-start gap-2 rounded-lg border border-border bg-background p-2">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-5 w-5 shrink-0"
                    checked={!!t.done}
                    disabled={!canWrite}
                    aria-label={t.label}
                    onChange={async (e) => {
                      const v = e.target.checked;
                      setList((l) => l.map((x) => (x.id === t.id ? { ...x, done: v ? 1 : 0 } : x)));
                      await api("PATCH", `/api/tasks/${t.id}`, { done: v }).catch(() => setList((l) => l.map((x) => (x.id === t.id ? { ...x, done: v ? 0 : 1 } : x))));
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    {editing === t.id ? (
                      <form className="flex gap-1" onSubmit={async (e) => { e.preventDefault(); await api("PATCH", `/api/tasks/${t.id}`, { label: editText }); setList((l) => l.map((x) => (x.id === t.id ? { ...x, label: editText } : x))); setEditing(null); }}>
                        <input className="input min-h-8 py-1" value={editText} onChange={(e) => setEditText(e.target.value)} autoFocus />
                        <button className="btn btn-sm">OK</button>
                      </form>
                    ) : (
                      <div className={`text-sm ${t.done ? "text-muted line-through" : "font-medium"}`}>{t.label}</div>
                    )}
                    {t.detail && <div className="text-xs text-muted">{t.detail}</div>}
                  </div>
                  {canWrite && (
                    <div className="flex shrink-0 gap-1">
                      <button className="btn btn-sm" aria-label="Edit task" onClick={() => { setEditing(t.id); setEditText(t.label); }}>✎</button>
                      <button className="btn btn-sm" aria-label="Delete task" onClick={async () => { await api("DELETE", `/api/tasks/${t.id}`); setList((l) => l.filter((x) => x.id !== t.id)); }}>✕</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {canWrite && (
        <form
          className="flex flex-wrap gap-2 border-t border-border pt-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const t = await api<TaskRow>("POST", `/api/teams/${teamId}/tasks`, { label: newLabel, member_id: newMember ? Number(newMember) : null });
            setList((l) => [...l, t]);
            setNewLabel("");
          }}
        >
          <input className="input flex-1" placeholder="Add your own task…" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} required />
          <select className="input w-auto" value={newMember} onChange={(e) => setNewMember(e.target.value)} aria-label="Task member">
            <option value="">Team</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <button className="btn">Add task</button>
        </form>
      )}
    </div>
  );
}

export function ShowdownExport({ text }: { text: string }) {
  return (
    <div className="space-y-2">
      <textarea className="input h-56 font-mono text-xs" readOnly value={text} aria-label="Showdown export" />
      <button className="btn w-full" onClick={async () => { await navigator.clipboard.writeText(text); toast("Copied Showdown export"); }}>Copy to clipboard</button>
    </div>
  );
}
