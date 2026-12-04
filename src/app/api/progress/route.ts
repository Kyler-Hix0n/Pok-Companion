import { body, json, write } from "@/lib/api";
import { bulkUpdate, updateProgress, type ProgressPatch } from "@/lib/progress";

/**
 * POST { saveId, entry, shiny?, patch }  or  { saveId, updates: [{ entry, shiny?, patch }] }
 * entry = "s:<speciesId>" or "f:<form-slug>"
 */
export const POST = write(async (req) => {
  const b = await body<{ saveId: number; entry?: string; shiny?: boolean; patch?: ProgressPatch; updates?: { entry: string; shiny?: boolean; patch: ProgressPatch }[] }>(req);
  if (b.updates) return json(bulkUpdate(Number(b.saveId), b.updates));
  return json(updateProgress(Number(b.saveId), String(b.entry), !!b.shiny, b.patch ?? {}));
});
