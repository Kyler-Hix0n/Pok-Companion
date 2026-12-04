import { body, json, write } from "@/lib/api";
import { deleteOwned, updateOwned } from "@/lib/cards";

export const PATCH = write(async (req, ctx: RouteContext<"/api/cards/collection/[id]">) => json(updateOwned(Number((await ctx.params).id), await body(req))));
export const DELETE = write(async (_req, ctx: RouteContext<"/api/cards/collection/[id]">) => {
  deleteOwned(Number((await ctx.params).id));
  return json({ ok: true });
});
