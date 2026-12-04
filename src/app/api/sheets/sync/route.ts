import { json, write } from "@/lib/api";
import { runSync } from "@/lib/sheets/sync";

export const POST = write(async () => {
  const r = await runSync();
  return json(r, r.ok ? 200 : 502);
});
