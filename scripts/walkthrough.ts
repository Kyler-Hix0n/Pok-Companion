/**
 * End-to-end walkthrough against a running server, over HTTP only.
 *
 *   BASE_URL=http://localhost:3000 [APP_PASSWORD=…] npm run walkthrough [-- --keep]
 *
 * For Pokémon Y, Sword and Shield it creates a save, finds a missing Pokémon by
 * area, marks it caught + stored, adds it to a team and generates its training
 * checklist. Then it syncs to Sheets twice (mock unless credentials are set) and
 * checks rows don't duplicate and unrelated tabs survive. Cleans up unless --keep.
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const auth: Record<string, string> = process.env.APP_PASSWORD ? { authorization: `Bearer ${process.env.APP_PASSWORD}` } : {};
const keep = process.argv.includes("--keep");

let failures = 0;
const ok = (cond: unknown, msg: string) => {
  console.log(`${cond ? "  ✓" : "  ✗"} ${msg}`);
  if (!cond) failures++;
};

async function call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, { method, headers: { ...auth, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  const data = text && res.headers.get("content-type")?.includes("json") ? JSON.parse(text) : text;
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${typeof data === "string" ? data : data.error}`);
  return data as T;
}

interface Scenario { game: "y" | "sword" | "shield"; dlc?: { dlc_ioa: boolean; dlc_ct: boolean }; unlock: string[]; query: string; label: string }

const SCENARIOS: Scenario[] = [
  { game: "y", unlock: ["kalos-route-2", "santalune-forest"], query: "location=kalos-route-2&now=1", label: "Kalos Route 2 (Catchable Now)" },
  { game: "sword", dlc: { dlc_ioa: true, dlc_ct: true }, unlock: ["galar-route-1", "galar-route-2", "galar-route-3", "galar-route-4"], query: "early=1&nowild=1&now=1", label: "Routes 1–4, Wild Area excluded" },
  { game: "shield", unlock: ["galar-route-2"], query: "location=galar-route-2&category=wild", label: "Galar Route 2 wild encounters" },
];

async function main() {
  console.log(`Walkthrough against ${BASE}`);
  const health = await call("GET", "/api/health");
  ok(health.species >= 1025, `catalog has ${health.species} species; Sheets mode: ${health.sheets}; writes: ${health.writeProtection}`);

  const created = { saves: [] as number[], teams: [] as number[] };
  const picked: Record<string, number> = {};
  const cleanup = async () => {
    if (keep) return console.log("Keeping walkthrough data (--keep).");
    for (const t of created.teams) await call("DELETE", `/api/teams/${t}`).catch(() => {});
    for (const s of created.saves) await call("DELETE", `/api/saves/${s}`).catch(() => {});
  };

  try {
    for (const sc of SCENARIOS) {
      console.log(`\n▶ ${sc.game.toUpperCase()}`);
      const save = await call("POST", "/api/saves", { game: sc.game, name: `Walkthrough ${sc.game} ${Date.now() % 10000}`, ...sc.dlc });
      created.saves.push(save.id);
      ok(save.game === sc.game, `created save “${save.name}” (#${save.id})`);
      const full = await call("GET", `/api/saves/${save.id}`);
      const dexes = full.summary.map((d: any) => `${d.dex.label}${d.dex.locked ? " 🔒" : ""}: ${d.stats.total}`);
      ok(true, `dexes: ${dexes.join(", ")}`);
      if (sc.game === "shield") ok(full.summary.filter((d: any) => d.dex.locked).length === 2, "DLC dexes locked on a save without DLC");

      await call("PUT", `/api/saves/${save.id}/areas`, { locations: sc.unlock, unlocked: true });
      const before = await call("GET", `/api/catch?save=${save.id}&${sc.query}`);
      ok(before.count > 0, `${sc.label}: ${before.count} missing Pokémon found`);
      const target = before.items[0];
      const where = target.acquisitions[0];
      ok(!!where, `picked ${target.name} — ${where?.locationName} · ${where?.methodLabel} · ${where?.levels}`);
      picked[sc.game] = target.speciesId;

      const p = await call("POST", "/api/progress", { saveId: save.id, entry: `s:${target.speciesId}`, patch: { stored: true, box: "Box 1", slot: "1" } });
      ok(p.seen && p.caught && p.stored, `marked ${target.name} seen + caught + stored`);
      const after = await call("GET", `/api/catch?save=${save.id}&${sc.query}`);
      ok(!after.items.some((i: any) => i.speciesId === target.speciesId), `${target.name} no longer listed as missing`);
      const summary = (await call("GET", `/api/saves/${save.id}`)).summary;
      ok(summary.some((d: any) => d.stats.stored === 1), `regional totals updated (${summary.map((d: any) => `${d.dex.key}: ${d.stats.stored}`).join(", ")})`);

      const team = await call("POST", "/api/teams", { name: `Walkthrough ${sc.game}`, game: sc.game, save_id: save.id });
      created.teams.push(team.id);
      const member = await call("POST", `/api/teams/${team.id}/members`, { pokemon: target.slug });
      ok(member.species_id === target.speciesId, `added ${target.name} to team “${team.name}”`);
      const detail = await call("GET", `/api/pokemon/${member.pokemon}?game=${sc.game}`);
      const moves = detail.moves.slice(0, 2).map((m: any) => m.slug);
      await call("PATCH", `/api/members/${member.id}`, { moves, nature: "Jolly", evs: { atk: 252, spe: 252 }, ability: detail.abilities[0]?.slug });
      const tasks = await call<any[]>("POST", `/api/teams/${team.id}/training`);
      const obtain = tasks.find((t) => t.kind === "obtain");
      ok(tasks.length >= 4, `training checklist generated with ${tasks.length} tasks (${[...new Set(tasks.map((t) => t.kind))].join(", ")})`);
      ok(obtain?.done === 1, `“${obtain?.label}” auto-checked because the save already has it`);
      const moveTask = tasks.find((t) => t.kind === "move");
      if (moveTask) {
        await call("PATCH", `/api/tasks/${moveTask.id}`, { done: true });
        const again = await call<any[]>("POST", `/api/teams/${team.id}/training`);
        ok(again.find((t) => t.id === moveTask.id)?.done === 1 && again.length === tasks.length, "regenerating keeps check-offs without duplicating tasks");
      }
      const analysis = await call("GET", `/api/teams/${team.id}`);
      ok(analysis.analyses[0].inSave?.stored === true, "team compares against linked save: member is stored");
      const sd = await call<string>("GET", `/api/teams/${team.id}/showdown`);
      ok(sd.includes("Jolly Nature"), `Showdown export: ${sd.split("\n")[0]}`);
    }

    console.log("\n▶ Isolation");
    const all = await call<any[]>("GET", "/api/saves");
    const [y, sw, sh] = created.saves.map((id) => all.find((s) => s.id === id));
    ok(sh.summary[0].stored === 1 && sw.summary[0].stored === 1, "each walkthrough save has exactly its own catch");
    ok(y.summary.find((d: any) => d.dex === "national-6").stored === 1, "Y National (Gen VI) dex counts the Y catch");

    console.log("\n▶ Sheets sync (twice)");
    const prevCfg = await call("GET", "/api/sheets/config");
    await call("PUT", "/api/sheets/config", { saveIds: created.saves, teamIds: created.teams, tabs: ["dex", "training", "trade"] });
    const s1 = await call("POST", "/api/sheets/sync");
    const s2 = await call("POST", "/api/sheets/sync");
    ok(s1.ok && s2.ok, `synced to ${s1.mode} spreadsheet`);
    for (const r of s2.results) ok(r.added === 0 && r.removed === 0 && r.rows === s1.results.find((x: any) => x.tab === r.tab).rows, `${r.tab}: ${r.rows} rows both times, no duplicates`);
    if (s1.mode === "mock") {
      const mock = await call("GET", "/api/sheets/mock");
      const titles = mock.tabs.map((t: any) => t.title);
      ok(titles.includes("Notes from friends"), `unrelated tab preserved (tabs: ${titles.join(", ")})`);
      const dexTab = mock.tabs.find((t: any) => t.title === "Dex Progress");
      const ids = dexTab.rows.slice(2).map((r: string[]) => r[0]);
      ok(new Set(ids).size === ids.length, `${ids.length} unique Row IDs in Dex Progress`);
    } else {
      console.log("  (Live Google Sheets: open the spreadsheet and confirm unrelated tabs are untouched.)");
    }
    const csv = await call<string>("GET", `/api/export/dex.csv?saves=${created.saves[0]}`);
    ok(csv.startsWith("Row ID,Game,Save,Regional Dex"), `CSV export: ${csv.split("\r\n").length - 2} rows`);
    await call("PUT", "/api/sheets/config", prevCfg);
  } finally {
    await cleanup();
  }
  console.log(failures ? `\n${failures} check(s) failed` : "\nAll walkthrough checks passed");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
