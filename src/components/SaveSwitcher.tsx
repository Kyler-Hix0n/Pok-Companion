"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { api } from "@/lib/client";

export interface SaveOption { id: number; name: string; game: string; gameShort: string; accent: string }

export function SaveSwitcher({ saves, activeId }: { saves: SaveOption[]; activeId: number | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const active = saves.find((s) => s.id === activeId);
  if (!saves.length)
    return (
      <a href="/saves" className="btn btn-sm btn-primary">
        + New save
      </a>
    );
  return (
    <label className="flex min-w-0 items-center gap-1.5">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: active?.accent ?? "#999" }} aria-hidden />
      <span className="sr-only">Active save</span>
      <select
        aria-label="Active game save"
        className="max-w-[44vw] truncate rounded-lg border border-border bg-card py-1.5 pl-2 pr-6 text-sm font-medium sm:max-w-xs"
        value={activeId ?? ""}
        disabled={pending}
        onChange={async (e) => {
          await api("POST", "/api/saves/active", { id: Number(e.target.value) });
          start(() => router.refresh());
        }}
      >
        {saves.map((s) => (
          <option key={s.id} value={s.id}>
            {s.gameShort} · {s.name}
          </option>
        ))}
      </select>
    </label>
  );
}
