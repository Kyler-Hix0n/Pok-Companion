import { json, read, intParam } from "@/lib/api";
import { catchNext } from "@/lib/dexview";
import { getActiveSave, getSave, ValidationError } from "@/lib/progress";
import type { AcqCategory } from "@/lib/acquisition";

/** GET /api/catch?save=1&location=galar-route-1&category=wild&method=surf&now=1&unlocked=1&early=1&nowild=1&postgame=1 */
export const GET = read((req) => {
  const u = new URL(req.url).searchParams;
  const id = intParam(u.get("save"));
  const save = id ? getSave(id) : getActiveSave();
  if (!save) throw new ValidationError("Save not found");
  const on = (k: string) => u.get(k) === "1";
  const r = catchNext(save, {
    dex: u.get("dex") ?? undefined, location: u.get("location") ?? undefined, category: (u.get("category") as AcqCategory) ?? "",
    method: u.get("method") ?? undefined, catchableNow: on("now"), unlockedOnly: on("unlocked"), earlyRoutes: on("early"),
    excludeWildArea: on("nowild"), includePostgame: u.has("postgame") ? on("postgame") : undefined,
  });
  return json({ save: { id: save.id, name: save.name, game: save.game }, count: r.items.length, items: r.items });
});
