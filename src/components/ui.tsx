import { TYPE_COLORS } from "@/lib/typechart";
import { titleCase } from "@/lib/format";

export function TypeBadge({ type, small }: { type: string; small?: boolean }) {
  return (
    <span
      className={`inline-block rounded px-1.5 ${small ? "text-[10px]" : "text-xs"} font-semibold uppercase text-white`}
      style={{ background: TYPE_COLORS[type] ?? "#888" }}
    >
      {type}
    </span>
  );
}

export function ProgressBar({ value, total, color = "var(--accent)" }: { value: number; total: number; color?: string }) {
  const pct = total ? Math.min(100, (value / total) * 100) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-border" role="progressbar" aria-valuenow={value} aria-valuemax={total}>
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export function StatusPill({ status, children }: { status: string; children?: React.ReactNode }) {
  const color: Record<string, string> = {
    legal: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
    illegal: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
    trade: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    transfer: "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300",
    unknown: "bg-gray-200 text-gray-700 dark:bg-gray-700/50 dark:text-gray-300",
  };
  return <span className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${color[status] ?? color.unknown}`}>{children ?? titleCase(status)}</span>;
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="muted mt-1">{children}</div>}
    </div>
  );
}

export function StaleNotice({ stale, fetchedAt, provider }: { stale?: boolean; fetchedAt?: number; provider: string }) {
  if (!stale) return null;
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
      {provider} is unreachable — showing cached data{fetchedAt ? ` from ${new Date(fetchedAt).toLocaleDateString()}` : ""}.
    </div>
  );
}
