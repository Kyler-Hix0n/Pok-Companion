import { body, json, read, write } from "@/lib/api";
import { getSave, getUnlocked, setUnlocked, ValidationError } from "@/lib/progress";

export const GET = read(async (_req, ctx: RouteContext<"/api/saves/[id]/areas">) => json([...getUnlocked(Number((await ctx.params).id))]));
export const PUT = write(async (req, ctx: RouteContext<"/api/saves/[id]/areas">) => {
  const id = Number((await ctx.params).id);
  if (!getSave(id)) throw new ValidationError("Save not found");
  const b = await body<{ locations: string[]; unlocked: boolean }>(req);
  if (!Array.isArray(b.locations)) throw new ValidationError("locations must be an array");
  setUnlocked(id, b.locations.filter((l) => typeof l === "string" && /^[a-z0-9-]+$/.test(l)), !!b.unlocked);
  return json([...getUnlocked(id)]);
});
