import { beforeEach, describe, expect, it } from "vitest";
import { freshDb } from "./helpers";
import { createSave, updateProgress } from "@/lib/progress";
import { createTeam, addMember, addCustomTask } from "@/lib/teams";
import { MockSheetsClient } from "@/lib/sheets/mock";
import { buildDexRows, runSync, setShareConfig, syncTab, lastSuccess, TABS, BANNER_PREFIX } from "@/lib/sheets/sync";
import { toCsv } from "@/lib/csv";
import { GoogleSheetsClient, signJwt } from "@/lib/sheets/client";
import crypto from "node:crypto";

beforeEach(() => freshDb());

function setup() {
  const y = createSave({ game: "y", name: "Kalos" });
  const sw = createSave({ game: "sword", name: "Galar" });
  updateProgress(y.id, "s:661", false, { stored: true, trade_count: 1 });
  const t = createTeam({ name: "Team A", game: "y", save_id: y.id });
  addMember(t.id, { pokemon: "fletchling" });
  addCustomTask(t.id, { label: "Get Sharp Beak" });
  setShareConfig({ spreadsheetId: "abc", saveIds: [y.id, sw.id], teamIds: [t.id], tabs: ["dex", "training", "trade"] });
  return { y, sw, t };
}

const tab = (c: MockSheetsClient, title: string) => c.state.tabs.find((t) => t.title === title)!;

describe("sheets sync", () => {
  it("repeated syncs don't duplicate rows and preserve unrelated tabs", async () => {
    const { y } = setup();
    const client = new MockSheetsClient({ tabs: [{ title: "Friends", sheetId: 0, rows: [["hello"], ["keep me"]] }] });
    const r1 = await runSync(client);
    expect(r1.ok).toBe(true);
    const dex1 = tab(client, TABS.dex).rows.length;
    const r2 = await runSync(client);
    expect(r2.ok).toBe(true);
    expect(tab(client, TABS.dex).rows.length).toBe(dex1);
    if (r2.ok) expect(r2.results.every((x) => x.added === 0 && x.removed === 0)).toBe(true);
    // ids unique
    const ids = tab(client, TABS.dex).rows.slice(2).map((r) => r[0]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(tab(client, "Friends").rows).toEqual([["hello"], ["keep me"]]);
    expect(tab(client, TABS.dex).rows[0][0]).toMatch(BANNER_PREFIX);
    expect(tab(client, TABS.dex).rows[1]).toContain("Regional Dex");
    expect(client.calls.filter((c) => c.includes("Friends"))).toEqual([]);
    // update in place
    updateProgress(y.id, "s:650", false, { caught: true });
    const r3 = await runSync(client);
    if (r3.ok) expect(r3.results.find((x) => x.tab === TABS.dex)!.updated).toBe(2); // Central Kalos + National rows
    expect(tab(client, TABS.dex).rows.length).toBe(dex1);
    const chespin = tab(client, TABS.dex).rows.find((r) => r[0] === `dex:${y.id}:kalos-central:650`)!;
    expect(chespin[7]).toBe("Yes");
    expect(lastSuccess()?.status).toBe("ok");
  });

  it("removes rows for saves no longer shared and clears leftover rows", async () => {
    const { y } = setup();
    const client = new MockSheetsClient();
    await runSync(client);
    const before = tab(client, TABS.dex).rows.length;
    setShareConfig({ saveIds: [y.id] });
    const r = await runSync(client);
    const after = tab(client, TABS.dex).rows.length;
    expect(after).toBeLessThan(before);
    expect(tab(client, TABS.dex).rows.every((row) => !String(row[2]).includes("Galar") || row[0].startsWith(BANNER_PREFIX))).toBe(true);
    if (r.ok) expect(r.results.find((x) => x.tab === TABS.dex)!.removed).toBe(before - after);
  });

  it("includes context columns (game, save, dex, team)", () => {
    const { y } = setup();
    const d = buildDexRows([y.id]);
    expect(d.header).toEqual(expect.arrayContaining(["Game", "Save", "Regional Dex"]));
    expect(d.rows[0].slice(1, 4)).toEqual(["Pokémon Y", "Kalos", "Central Kalos"]);
  });

  it("records sync errors", async () => {
    setShareConfig({ saveIds: [], teamIds: [] });
    const r = await runSync(new MockSheetsClient());
    expect(r.ok).toBe(false);
  });

  it("works against the Google client with a mocked HTTP API", async () => {
    const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const store = new MockSheetsClient({ tabs: [{ title: "Other", sheetId: 0, rows: [["x"]] }] });
    const fakeFetch = async (url: string, init?: RequestInit) => {
      const ok = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
      if (url.startsWith("https://oauth2.googleapis.com")) return ok({ access_token: "t", expires_in: 3600 });
      const u = new URL(url);
      const path = decodeURIComponent(u.pathname.replace(/^\/v4\/spreadsheets\/[^/:]+/, ""));
      if (path === "" && init?.method !== "POST") return ok({ sheets: (await store.listTabs()).map((p) => ({ properties: p })) });
      if (path === ":batchUpdate") { await store.addTab(JSON.parse(String(init!.body)).requests[0].addSheet.properties.title); return ok({}); }
      const m = /^\/values\/(.+?)(:clear)?$/.exec(path)!;
      if (m[2]) { await store.clearValues(m[1]); return ok({}); }
      if (init?.method === "PUT") { await store.updateValues(m[1], JSON.parse(String(init.body)).values); return ok({}); }
      return ok({ values: await store.getValues(m[1]) });
    };
    const client = new GoogleSheetsClient({ client_email: "svc@test.iam.gserviceaccount.com", private_key: pem }, "sheet", fakeFetch as any);
    const data = { header: ["Row ID", "A"], rows: [["r1", "1"], ["r2", "2"]] };
    await syncTab(client, "Trade List", data);
    await syncTab(client, "Trade List", { header: data.header, rows: [["r2", "22"], ["r3", "3"]] });
    expect(tab(store, "Trade List").rows.slice(2)).toEqual([["r2", "22"], ["r3", "3"]]);
    expect(tab(store, "Other").rows).toEqual([["x"]]);
    expect(signJwt({ client_email: "a@b", private_key: pem }).split(".")).toHaveLength(3);
  });
});

describe("csv", () => {
  it("escapes and neutralises formulas", () => {
    const csv = toCsv({ header: ["a", "b"], rows: [["x,y", '=HYPERLINK("bad")'], ["line\nbreak", 3]] });
    expect(csv).toBe('a,b\r\n"x,y","\'=HYPERLINK(""bad"")"\r\n"line\nbreak",3\r\n');
  });
});
