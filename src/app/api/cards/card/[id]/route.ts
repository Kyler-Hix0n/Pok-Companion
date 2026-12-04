import { json, read } from "@/lib/api";
import { getCard } from "@/lib/cards";

export const GET = read(async (_req, ctx: RouteContext<"/api/cards/card/[id]">) => json(await getCard((await ctx.params).id)));
