import { json, write } from "@/lib/api";
import { generateTraining } from "@/lib/teams";

/** Generate or refresh the training checklist (keeps check-offs and custom tasks). */
export const POST = write(async (_req, ctx: RouteContext<"/api/teams/[id]/training">) => json(await generateTraining(Number((await ctx.params).id))));
