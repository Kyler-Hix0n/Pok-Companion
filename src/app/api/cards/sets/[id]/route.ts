import { json, read } from "@/lib/api";
import { getSet, setProgress } from "@/lib/cards";

export const GET = read(async (_req, ctx: RouteContext<"/api/cards/sets/[id]">) => {
  const { set, stale } = await getSet((await ctx.params).id);
  const p = setProgress(set.id, set.cards);
  return json({ set, stale, owned: p.ownedCount, total: p.total, pct: p.pct });
});
