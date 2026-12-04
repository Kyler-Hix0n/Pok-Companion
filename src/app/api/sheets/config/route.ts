import { body, json, read, write } from "@/lib/api";
import { getShareConfig, setShareConfig, TABS, type TabKey } from "@/lib/sheets/sync";
import { ValidationError } from "@/lib/progress";

export const GET = read(() => json(getShareConfig()));
export const PUT = write(async (req) => {
  const b = await body<{ spreadsheetId?: string; saveIds?: number[]; teamIds?: number[]; tabs?: string[] }>(req);
  if (b.tabs && !b.tabs.every((t) => t in TABS)) throw new ValidationError("Unknown tab");
  if (b.spreadsheetId && !/^[A-Za-z0-9_\-]{10,}$|^https:\/\/docs\.google\.com\/spreadsheets\/d\//.test(b.spreadsheetId.trim())) throw new ValidationError("That doesn't look like a spreadsheet ID or URL");
  return json(setShareConfig({
    ...(b.spreadsheetId !== undefined ? { spreadsheetId: b.spreadsheetId } : {}),
    ...(b.saveIds ? { saveIds: b.saveIds.map(Number) } : {}),
    ...(b.teamIds ? { teamIds: b.teamIds.map(Number) } : {}),
    ...(b.tabs ? { tabs: b.tabs as TabKey[] } : {}),
  }));
});
