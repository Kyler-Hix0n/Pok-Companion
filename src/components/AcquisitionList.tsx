import Link from "next/link";
import type { Acquisition } from "@/lib/acquisition";
import { CATEGORY_LABEL } from "@/lib/acquisition";
import { DLC_NAMES } from "@/lib/games";

const CAT_STYLE: Record<string, string> = {
  wild: "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200",
  static: "bg-teal-100 text-teal-900 dark:bg-teal-900/40 dark:text-teal-200",
  gift: "bg-pink-100 text-pink-900 dark:bg-pink-900/40 dark:text-pink-200",
  fossil: "bg-stone-200 text-stone-900 dark:bg-stone-700/50 dark:text-stone-200",
  "npc-trade": "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
  raid: "bg-fuchsia-100 text-fuchsia-900 dark:bg-fuchsia-900/40 dark:text-fuchsia-200",
  "friend-safari": "bg-lime-100 text-lime-900 dark:bg-lime-900/40 dark:text-lime-200",
  evolution: "bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200",
  breed: "bg-orange-100 text-orange-900 dark:bg-orange-900/40 dark:text-orange-200",
  "version-trade": "bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200",
  unknown: "bg-gray-200 text-gray-800 dark:bg-gray-700/50 dark:text-gray-200",
  transfer: "bg-purple-100 text-purple-900 dark:bg-purple-900/40 dark:text-purple-200",
};

export function CategoryTag({ category }: { category: string }) {
  return <span className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${CAT_STYLE[category] ?? CAT_STYLE.unknown}`}>{CATEGORY_LABEL[category as keyof typeof CATEGORY_LABEL] ?? category}</span>;
}

/** Groups acquisitions by location; shows method, levels, requirements and sources. */
export function AcquisitionList({ items, max = 8 }: { items: Acquisition[]; max?: number }) {
  const shown = items.slice(0, max);
  return (
    <ul className="space-y-1.5">
      {shown.map((a, i) => (
        <li key={i} className="text-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            <CategoryTag category={a.category} />
            <span className="font-medium">{a.locationName ?? "Unknown location"}</span>
            {a.methodLabel && a.methodLabel !== CATEGORY_LABEL[a.category] && <span className="text-muted">· {a.methodLabel}</span>}
            {a.levels && <span className="text-muted">· {a.levels}</span>}
            {a.chance && a.category === "wild" ? <span className="text-muted">· {a.chance}%</span> : null}
            {a.postgame && <span className="chip border-amber-400 text-amber-700 dark:text-amber-300">Postgame</span>}
            {a.dlc && <span className="chip">{DLC_NAMES[a.dlc]}</span>}
          </div>
          {a.requirements.length > 0 && <div className="pl-1 text-xs text-muted">{a.requirements.join(" · ")}</div>}
          <div className="pl-1 text-[11px]">
            {a.sources.map((s) => (
              <Link key={s.url} href={s.url} target="_blank" rel="noreferrer" className="link">
                {s.label}
              </Link>
            ))}
          </div>
        </li>
      ))}
      {items.length > max && <li className="text-xs text-muted">+{items.length - max} more locations</li>}
    </ul>
  );
}
