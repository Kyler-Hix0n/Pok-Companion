import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

// Single SQLite file; persistent for single-instance deployments.
// DATA_DIR defaults to ./data. Tests use DATABASE_PATH=":memory:".

const MIGRATIONS: string[] = [
  `
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE IF NOT EXISTS saves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game TEXT NOT NULL CHECK (game IN ('y','sword','shield')),
    name TEXT NOT NULL,
    dlc_ioa INTEGER NOT NULL DEFAULT 0,
    dlc_ct INTEGER NOT NULL DEFAULT 0,
    postgame INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- entry: 's:<speciesId>' for a species, 'f:<pokemon-form slug>' for an alternate form.
  CREATE TABLE IF NOT EXISTS progress (
    save_id INTEGER NOT NULL REFERENCES saves(id) ON DELETE CASCADE,
    entry TEXT NOT NULL,
    shiny INTEGER NOT NULL DEFAULT 0,
    seen INTEGER NOT NULL DEFAULT 0,
    caught INTEGER NOT NULL DEFAULT 0,
    stored INTEGER NOT NULL DEFAULT 0,
    box TEXT,
    slot TEXT,
    notes TEXT,
    trade_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (save_id, entry, shiny)
  );

  CREATE TABLE IF NOT EXISTS unlocked_areas (
    save_id INTEGER NOT NULL REFERENCES saves(id) ON DELETE CASCADE,
    location TEXT NOT NULL,
    PRIMARY KEY (save_id, location)
  );

  CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    game TEXT NOT NULL CHECK (game IN ('y','sword','shield')),
    save_id INTEGER REFERENCES saves(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS team_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    slot INTEGER NOT NULL,
    species_id INTEGER NOT NULL,
    pokemon TEXT NOT NULL,
    mega TEXT,
    nickname TEXT,
    level INTEGER,
    ability TEXT,
    item TEXT,
    nature TEXT,
    evs TEXT NOT NULL DEFAULT '{}',
    ivs TEXT NOT NULL DEFAULT '{}',
    moves TEXT NOT NULL DEFAULT '[]',
    shiny INTEGER NOT NULL DEFAULT 0,
    gender TEXT,
    notes TEXT
  );

  CREATE TABLE IF NOT EXISTS training_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    member_id INTEGER REFERENCES team_members(id) ON DELETE CASCADE,
    task_key TEXT,
    kind TEXT NOT NULL,
    label TEXT NOT NULL,
    detail TEXT,
    done INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL DEFAULT 0,
    custom INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (team_id, task_key)
  );

  CREATE TABLE IF NOT EXISTS provider_cache (
    url TEXT PRIMARY KEY,
    body TEXT NOT NULL,
    fetched_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sync_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    target TEXT NOT NULL,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    finished_at TEXT,
    status TEXT NOT NULL,
    message TEXT,
    stats TEXT
  );

  CREATE TABLE IF NOT EXISTS card_collection (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id TEXT NOT NULL,
    variant TEXT NOT NULL DEFAULT 'normal',
    condition TEXT NOT NULL DEFAULT 'NM',
    quantity INTEGER NOT NULL DEFAULT 0,
    wishlist INTEGER NOT NULL DEFAULT 0,
    binder TEXT,
    notes TEXT,
    card_name TEXT NOT NULL,
    set_id TEXT NOT NULL,
    set_name TEXT,
    local_id TEXT,
    image TEXT,
    dex_ids TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (card_id, variant, condition)
  );
  CREATE INDEX IF NOT EXISTS idx_cards_set ON card_collection(set_id);
  `,
];

type DB = DatabaseSync;
const g = globalThis as unknown as { __pokedb?: DB; __pokedbPath?: string };

export function dbPath(): string {
  if (process.env.DATABASE_PATH) return process.env.DATABASE_PATH;
  const dir = process.env.DATA_DIR ?? path.join(process.cwd(), "data");
  return path.join(dir, "app.db");
}

function open(file: string): DB {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  // node:sqlite returns null-prototype rows; convert to plain objects so they can be
  // serialized to Client Components and compared with ordinary objects.
  const prepare = db.prepare.bind(db);
  (db as { prepare: typeof prepare }).prepare = (sql: string) => {
    const st = prepare(sql);
    const all = st.all.bind(st);
    const get = st.get.bind(st);
    Object.assign(st, {
      all: (...a: Parameters<typeof all>) => all(...a).map((r) => ({ ...r })),
      get: (...a: Parameters<typeof get>) => {
        const r = get(...a);
        return r ? { ...r } : r;
      },
    });
    return st;
  };
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec("CREATE TABLE IF NOT EXISTS schema_version (v INTEGER NOT NULL)");
  const row = db.prepare("SELECT v FROM schema_version").get() as { v: number } | undefined;
  let v = row?.v ?? 0;
  if (!row) db.prepare("INSERT INTO schema_version (v) VALUES (0)").run();
  for (; v < MIGRATIONS.length; v++) {
    db.exec("BEGIN");
    db.exec(MIGRATIONS[v]);
    db.prepare("UPDATE schema_version SET v = ?").run(v + 1);
    db.exec("COMMIT");
  }
  return db;
}

export function db(): DB {
  const file = dbPath();
  if (!g.__pokedb || g.__pokedbPath !== file) {
    g.__pokedb = open(file);
    g.__pokedbPath = file;
  }
  return g.__pokedb;
}

/** Replace the connection (tests). */
export function resetDb(): DB {
  g.__pokedb?.close();
  g.__pokedb = undefined;
  return db();
}

export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec("BEGIN");
  try {
    const r = fn();
    d.exec("COMMIT");
    return r;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

export function getSetting<T>(key: string, fallback: T): T {
  const row = db().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  if (!row) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export function setSetting(key: string, value: unknown) {
  db()
    .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(key, JSON.stringify(value));
}
