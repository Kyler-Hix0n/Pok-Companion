import { body, json, write } from "@/lib/api";
import { deleteTask, updateTask } from "@/lib/teams";

export const PATCH = write(async (req, ctx: RouteContext<"/api/tasks/[id]">) => json(updateTask(Number((await ctx.params).id), await body(req))));
export const DELETE = write(async (_req, ctx: RouteContext<"/api/tasks/[id]">) => {
  deleteTask(Number((await ctx.params).id));
  return json({ ok: true });
});
