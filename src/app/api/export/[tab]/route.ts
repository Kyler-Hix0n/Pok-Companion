import { read } from "@/lib/api";
import { buildTab, getShareConfig, TABS, type TabKey } from "@/lib/sheets/sync";
import { toCsv } from "@/lib/csv";
import { ValidationError } from "@/lib/progress";

/** CSV fallback: /api/export/dex.csv?saves=1,2  ·  training.csv?teams=1  ·  trade.csv?saves=1 */
export const GET = read(async (req, ctx: RouteContext<"/api/export/[tab]">) => {
  const key = (await ctx.params).tab.replace(/\.csv$/, "") as TabKey;
  if (!(key in TABS)) throw new ValidationError("Unknown export");
  const url = new URL(req.url);
  const ids = (p: string) => url.searchParams.get(p)?.split(",").filter(Boolean).map(Number);
  const cfg = getShareConfig();
  const data = buildTab(key, { ...cfg, saveIds: ids("saves") ?? cfg.saveIds, teamIds: ids("teams") ?? cfg.teamIds });
  return new Response(toCsv(data), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="live-pokedex-${key}.csv"`,
    },
  });
});
