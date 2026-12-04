import { body, json, read, write } from "@/lib/api";
import { createSave, listSaves, saveSummary } from "@/lib/progress";

export const GET = read(() => json(listSaves().map((s) => ({ ...s, summary: saveSummary(s).map((d) => ({ dex: d.dex.key, label: d.dex.label, locked: d.dex.locked, ...d.stats })) }))));
export const POST = write(async (req) => json(createSave(await body(req)), 201));
