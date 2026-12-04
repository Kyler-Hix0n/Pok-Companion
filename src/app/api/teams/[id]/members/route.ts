import { body, json, write } from "@/lib/api";
import { addMember } from "@/lib/teams";

export const POST = write(async (req, ctx: RouteContext<"/api/teams/[id]/members">) => json(addMember(Number((await ctx.params).id), await body(req)), 201));
