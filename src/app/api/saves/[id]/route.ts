import { body, json, read, write } from "@/lib/api";
import { deleteSave, getSave, saveSummary, updateSave, ValidationError } from "@/lib/progress";

export const GET = read(async (_req, ctx: RouteContext<"/api/saves/[id]">) => {
  const s = getSave(Number((await ctx.params).id));
  if (!s) throw new ValidationError("Save not found");
  return json({ ...s, summary: saveSummary(s) });
});
export const PATCH = write(async (req, ctx: RouteContext<"/api/saves/[id]">) => json(updateSave(Number((await ctx.params).id), await body(req))));
export const DELETE = write(async (_req, ctx: RouteContext<"/api/saves/[id]">) => {
  deleteSave(Number((await ctx.params).id));
  return json({ ok: true });
});
