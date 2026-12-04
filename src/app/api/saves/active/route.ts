import { body, json, write } from "@/lib/api";
import { getActiveSave, setActiveSave } from "@/lib/progress";

// Switching the active save is a lightweight preference but still a write.
export const POST = write(async (req) => {
  const { id } = await body<{ id: number }>(req);
  setActiveSave(Number(id));
  return json(getActiveSave());
});
