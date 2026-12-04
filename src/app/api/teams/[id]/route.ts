import { body, json, read, write } from "@/lib/api";
import { analyzeTeam, deleteTeam, getTasks, updateTeam } from "@/lib/teams";

export const GET = read(async (_req, ctx: RouteContext<"/api/teams/[id]">) => {
  const id = Number((await ctx.params).id);
  const a = await analyzeTeam(id);
  return json({ ...a, tasks: getTasks(id) });
});
export const PATCH = write(async (req, ctx: RouteContext<"/api/teams/[id]">) => json(updateTeam(Number((await ctx.params).id), await body(req))));
export const DELETE = write(async (_req, ctx: RouteContext<"/api/teams/[id]">) => {
  deleteTeam(Number((await ctx.params).id));
  return json({ ok: true });
});
