import { cookies } from "next/headers";
import { canWriteWithCookie, passwordConfigured, SESSION_COOKIE } from "./auth";
import { getActiveSave, listSaves } from "./progress";
import { GAMES } from "./games";

/** Shared server-side context for pages. */
export async function pageContext() {
  const jar = await cookies();
  const canWrite = canWriteWithCookie(jar.get(SESSION_COOKIE)?.value);
  const saves = listSaves();
  const active = getActiveSave();
  return {
    canWrite,
    passwordConfigured: passwordConfigured(),
    saves,
    active,
    activeGame: active ? GAMES[active.game] : null,
    saveOptions: saves.map((s) => ({ id: s.id, name: s.name, game: s.game, gameShort: GAMES[s.game].short, accent: GAMES[s.game].accent })),
  };
}

export const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
