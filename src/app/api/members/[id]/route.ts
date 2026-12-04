import { body, json, write } from "@/lib/api";
import { removeMember, updateMember } from "@/lib/teams";

export const PATCH = write(async (req, ctx: RouteContext<"/api/members/[id]">) => json(updateMember(Number((await ctx.params).id), await body(req))));
export const DELETE = write(async (_req, ctx: RouteContext<"/api/members/[id]">) => {
  removeMember(Number((await ctx.params).id));
  return json({ ok: true });
});
