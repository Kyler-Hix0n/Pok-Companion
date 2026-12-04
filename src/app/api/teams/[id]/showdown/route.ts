import { read } from "@/lib/api";
import { getMembers, getTeam, toExportMembers } from "@/lib/teams";
import { toShowdown } from "@/lib/showdown";
import { ValidationError } from "@/lib/progress";

export const GET = read(async (_req, ctx: RouteContext<"/api/teams/[id]/showdown">) => {
  const id = Number((await ctx.params).id);
  if (!getTeam(id)) throw new ValidationError("Team not found");
  return new Response(toShowdown(toExportMembers(getMembers(id))), { headers: { "content-type": "text/plain; charset=utf-8" } });
});
