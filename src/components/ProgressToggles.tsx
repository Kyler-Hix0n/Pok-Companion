"use client";
import { useState } from "react";
import { api } from "@/lib/client";

export interface ProgressState { seen: boolean; caught: boolean; stored: boolean }

/** Seen / Caught / In Living Dex toggles with optimistic updates (stored ⇒ caught ⇒ seen). */
export function ProgressToggles({
  saveId, entry, shiny = false, initial, disabled, size = "md", onChange,
}: {
  saveId: number; entry: string; shiny?: boolean; initial: ProgressState; disabled?: boolean; size?: "sm" | "md";
  onChange?: (s: ProgressState) => void;
}) {
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function toggle(field: keyof ProgressState) {
    const value = !s[field];
    const prev = s;
    const next = { ...s, [field]: value };
    if (field === "stored" && value) Object.assign(next, { caught: true, seen: true });
    if (field === "caught") {
      if (value) next.seen = true;
      else next.stored = false;
    }
    if (field === "seen" && !value) Object.assign(next, { caught: false, stored: false });
    setS(next);
    onChange?.(next);
    setBusy(true);
    try {
      const r = await api("POST", "/api/progress", { saveId, entry, shiny, patch: { [field]: value } });
      const conf = { seen: !!r.seen, caught: !!r.caught, stored: !!r.stored };
      setS(conf);
      onChange?.(conf);
    } catch {
      setS(prev);
      onChange?.(prev);
    } finally {
      setBusy(false);
    }
  }

  const base = size === "sm" ? "h-9 min-w-9 px-2 text-xs" : "h-11 px-3 text-sm";
  const btn = (field: keyof ProgressState, label: string, short: string, on: string) => (
    <button
      type="button"
      aria-pressed={s[field]}
      disabled={disabled || busy}
      onClick={() => toggle(field)}
      title={label}
      className={`${base} rounded-lg border font-semibold transition-colors disabled:opacity-60 ${s[field] ? on : "border-border bg-card text-muted"}`}
    >
      <span className={size === "sm" ? "sm:hidden" : "hidden"}>{short}</span>
      <span className={size === "sm" ? "hidden sm:inline" : ""}>{label}</span>
    </button>
  );
  return (
    <div className="flex gap-1.5" role="group" aria-label="Progress">
      {btn("seen", "Seen", "S", "border-sky-500 bg-sky-500 text-white")}
      {btn("caught", "Caught", "C", "border-emerald-600 bg-emerald-600 text-white")}
      {btn("stored", "In Living Dex", "L", "border-violet-600 bg-violet-600 text-white")}
    </div>
  );
}
