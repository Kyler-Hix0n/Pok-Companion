import { body, json, write } from "@/lib/api";
import { addCustomTask } from "@/lib/teams";

export const POST = write(async (req, ctx: RouteContext<"/api/teams/[id]/tasks">) => json(addCustomTask(Number((await ctx.params).id), await body(req)), 201));
