# Live Pokédex

A mobile-friendly companion for **Pokémon Y, Sword and Shield**: a full Pokédex with lore, a per-save Living Dex tracker, Catch Next and Trade lists, a game-aware Team Builder with training checklists and Showdown export, one-way Google Sheets sharing, and a separate tracker for physical Pokémon TCG cards.

Stack: Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · SQLite via Node's built-in `node:sqlite` (no native build step) · Vitest.

## How to run it

### 1. Install Node.js (one time)

You need **Node.js 22.13 or newer** (developed on Node 26). Check with `node -v`. If it's missing on a Mac:

```bash
brew install node
```

(or download the installer from https://nodejs.org).

### 2. Install dependencies (one time)

From the project folder:

```bash
cd ~/Desktop/PokeCompanion
npm install
```

### 3. Load the demo data (optional, recommended the first time)

```bash
npm run seed
```

This creates three example saves (one each for Y, Sword and Shield), three teams with training checklists, and a few cards, so every screen has something in it. It does nothing if you already have data. To wipe **everything** and start over with fresh demo data, run `npm run seed -- --force`. To start empty, skip this step and create your own saves on the **Saves** page.

### 4. Start the app on your computer

```bash
npm run dev
```

Open **http://localhost:3000** in your browser. Stop it with `Ctrl+C`. Your data is kept in `data/app.db` between runs.

In this development mode, editing needs no password.

### 5. Use it on your phone (same Wi-Fi)

The development server only accepts your own computer, so for your phone run the production build instead:

```bash
npm run build
APP_PASSWORD='pick-a-password' INSECURE_COOKIES=1 npm start -- -H 0.0.0.0
```

1. Find your computer's local IP address: `ipconfig getifaddr en0` (try `en1` if that prints nothing).
2. On your phone, open `http://<that-ip>:3000`, for example `http://192.168.1.20:3000`.
3. Tap **More → Sign in to edit** and enter the password you picked. Without signing in, the app is read-only.

Notes:
- `INSECURE_COOKIES=1` lets sign-in work over plain `http://` on your home network. Leave it out once you serve the app over HTTPS.
- In Safari, **Share → Add to Home Screen** gives you an app-style icon.
- If the phone can't connect, check both devices are on the same network and allow incoming connections for `node` if macOS asks.
- Run `npm run build` again after you change or update the code.

### 6. Hosting it on the internet (optional)

Run a single instance with persistent storage, and always set a password:

```bash
npm run build
APP_PASSWORD='long-password' SESSION_SECRET='random-64-characters' DATA_DIR=/var/lib/live-pokedex npm start
```

- The database is `$DATA_DIR/app.db` (default `./data/app.db`). Put `DATA_DIR` on a persistent disk and back it up.
- Serve the app over HTTPS (most hosts or a reverse proxy do this for you).
- In production, the app refuses all edits until `APP_PASSWORD` is set.
- The bundled Pokédex data (`data/snapshot/`, `data/curated/`) must be deployed with the app.

### Optional: Google Sheets sharing

The app works fully without Google. To publish to a real spreadsheet, add your service-account key to a `.env.local` file in the project folder (copy `.env.example`), then restart the app. Step-by-step setup is in [Google Sheets setup](#google-sheets-setup-service-account) below.

### Troubleshooting

| Problem | Fix |
|---|---|
| `command not found: node` / `npm` | Install Node.js (step 1), then open a new terminal window. |
| `Port 3000 is in use` | Stop the other app, or use another port: `npm run dev -- -p 3001` (or `npm start -- -p 3001`). |
| “Read-only” banner and edits fail | You're in production mode: sign in at `/login` with your `APP_PASSWORD`, or set one if you haven't. |
| Pokémon artwork, flavor text or cards don't load | The external APIs are unreachable. Searching, the Living Dex and Catch Next still work offline, and anything viewed before is cached. |
| Want to check everything works | Run `npm test`. With the app running, also run `BASE_URL=http://localhost:3000 npm run walkthrough`. |

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run seed` (`-- --force` to wipe & reseed) | Demo data for every section |
| `npm test` | Vitest suite (44 tests: pagination, isolation, completion, forms, legality, training, Sheets, CSV, cards, outages, auth) |
| `npm run typecheck` / `npm run lint` | `next typegen && tsc`, ESLint |
| `npm run walkthrough` | HTTP end-to-end walkthrough of all three games against a running server (`BASE_URL`, optional `APP_PASSWORD`; `-- --keep` keeps the data) |
| `npm run verify:catalog` | Follows PokéAPI pagination live and compares counts with the snapshot |
| `npm run data:snapshot` | Rebuilds the offline catalog from PokéAPI (~5,000 cached requests the first time) |

## Environment variables

See [`.env.example`](.env.example). All are optional.

| Variable | Purpose |
|---|---|
| `APP_PASSWORD` | Enables sign-in; all writes require it. **Without it, production refuses writes.** |
| `SESSION_SECRET` | HMAC key for session cookies (defaults to one derived from `APP_PASSWORD`). |
| `ALLOW_OPEN_WRITES=1` | Allow password-less writes in production (only behind your own auth proxy/VPN). |
| `INSECURE_COOKIES=1` | Allow the session cookie over plain HTTP in production. |
| `DATA_DIR` | Directory for `app.db`. |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Service-account key (raw JSON or base64). Or `GOOGLE_SERVICE_ACCOUNT_EMAIL` + `GOOGLE_PRIVATE_KEY`. |
| `SHEETS_MODE=mock` | Force the local mock spreadsheet. |
| `POKEAPI_BASE`, `TCGDEX_BASE`, `DISABLE_WIKIPEDIA=1` | Provider overrides. |

## Walkthrough

1. **Pick a save.** The header's save switcher is on every page. The seed creates *Kalos Adventure* (Y), *Sword Champion Run* (both DLC) and *Shield Living Dex* (no DLC). **Saves** lets you create more per game, rename, toggle DLC and “Beat the Champion” (postgame), or delete.
2. **Pokédex.** Search by name, number (`25`, `#661`) or form (`alola`, `mega`, `mr mime galar`). Filter by type, generation and confirmed availability. The full 1,025-species catalog stays browsable whatever save is active. A species page shows artwork, types, stats, abilities, evolution family, **Lore & Pokédex Entries** (active game's entry first, each labeled by game, plus a Wikipedia summary only when the article clearly matches), where to get it in your active game, related TCG cards, and quick actions (Seen / Caught / In Living Dex, box/slot, trade count, Add to Team).
3. **Living Dex.** Tabs per regional dex: Central/Coastal/Mountain Kalos + National (Gen VI) for Y; Galar, Isle of Armor and Crown Tundra for Sword/Shield (DLC tabs lock if not owned). Tap **S / C / L** on any row. Un-ticking **L** keeps the Pokémon Caught. Tap a name for box/slot/notes/“for trade”. **Forms** and **Shiny** are optional checklists that never change the dex denominator.
4. **Catch Next.** Mark areas unlocked (bottom of the filter card). Filter by area, acquisition type (wild, one-time, gift, fossil, in-game trade, Max Raid, Friend Safari, evolve, breed, version trade, unknown) and encounter method (grass, surf, rods, hordes, overworld…). Use **Catchable Now** (direct encounters in unlocked areas). In Sword/Shield, **Routes 1–4** and **Exclude Wild Area** are available. Each entry shows levels, rates, conditions, postgame/DLC tags and source links.
5. **Trade List.** Missing version exclusives plus anything you've marked “for trade”, per save or across saves.
6. **Teams.** Create a team for Y, Sword or Shield, optionally linked to a save. Up to six members, each with form, Mega (Y), ability, item, nature, EVs/IVs, four moves and notes. Learnsets come from the selected game. The page checks legality (legal / illegal / trade / transfer / unknown), shows the defensive type chart, compares members against the linked save, generates an editable **training checklist** (regenerating keeps your check-offs and custom tasks), and gives a copyable **Showdown export**.
7. **Share.** Choose saves/teams/tabs, then **Sync to Google Sheets**. Without credentials it syncs to a local mock spreadsheet you can preview on the page. CSV downloads always work.
8. **Cards.** Search TCGdex (English) by name and/or collector number (`Charizard 4/102`), optionally within a set. Add with variant/finish, condition, quantity, binder, wishlist. Browse sets for owned-vs-missing, and filter your collection by wishlist, duplicates or binder. Card ownership never touches game saves.

## Google Sheets setup (service account)

1. In Google Cloud Console, create a project and enable the **Google Sheets API**.
2. Create a **service account** → *Keys* → *Add key* → JSON. Put the file's contents in `GOOGLE_SERVICE_ACCOUNT_JSON` (or base64-encode it).
3. Open the spreadsheet you own → **Share** → add the service account's email (`…@….iam.gserviceaccount.com`) as **Editor**. The Share page shows that email once configured.
4. Paste the spreadsheet URL or ID on the Share page, pick saves/teams, and sync. Who can *view* the sheet is managed by you in Google Sheets.

How sync works: it's one-way and on demand, with the app as the source of truth. The tabs **Dex Progress**, **Training** and **Trade List** are created if missing. Row 1 is a banner saying the tab is regenerated from the app, row 2 is the header, and column A holds a stable Row ID (`dex:<save>:<dex>:<species>`, `task:<id>`, `trade:<save>:<need|offer>:<entry>:<shiny>`). Existing rows are updated in place, new rows are appended, and rows no longer shared are removed. Other tabs are never read or written. Every row includes game, save and dex or team name. Values are written `RAW`, so nothing is interpreted as a formula. Two-way editing is intentionally out of scope.

## Security

- Every mutating API route goes through `requireWrite()` (`src/lib/auth.ts`). Without `APP_PASSWORD`, writes are allowed **only in development**.
- Sessions are HMAC-signed, `HttpOnly`, `SameSite=Lax` and `Secure` in production, and expire after 30 days. Login is rate-limited per IP.
- Reads (pages and GET APIs) are public. If your progress shouldn't be public, put the app behind your host's auth or a VPN.
- Google credentials stay server-side and are never sent to the browser.

## Data sources and how they're used

| Data | Source |
|---|---|
| Species, forms, types, dexes, evolutions, encounters, moves, abilities, items | [PokéAPI](https://pokeapi.co). Bundled snapshot (`data/snapshot`, built by `scripts/build-snapshot.ts` following every `next` link) plus on-demand detail fetches cached in SQLite. |
| Flavor text, stats, abilities, learnsets | PokéAPI on demand, cached 30 days. If PokéAPI is down, cached data is served with a notice. Uncached pages show a clear fallback. |
| Background summary | Wikipedia REST summary, accepted only if the article is a standard page titled with the species name and identifies it as a Pokémon. |
| Y Mega Stones, Y gifts/statics/fossils/in-game trades | `data/curated/*.json`, compiled from Serebii pages (URL per entry). Unconfirmed fields are `null` and shown as *unknown*. |
| Wild Area location list | Bulbapedia's Wild Area article (`src/lib/games.ts`). |
| Cards | [TCGdex](https://tcgdex.dev) English API. TCG Pocket (digital) sets are excluded. Species links use TCGdex's National Dex field. |

## Verification performed

- `npm test`: 44 passing. Covers pagination following `next` links, a snapshot count equal to the provider count (1,025 species), regional roster sizes (153/153/151/721/400/211/210), isolated save progress, stored ⇒ caught ⇒ seen invariants, roster-only completion (forms and shinies excluded), forms per game, X/Y and Sword/Shield exclusives, DLC locking, team persistence and validation, Mega Stone/learnset/form legality, training regeneration keeping check-offs, Showdown names, repeated Sheets sync (no duplicates, unrelated tabs intact, in-place updates, removals) through both the mock and the Google client with a mocked HTTP API, CSV escaping, same-name cards across sets, stale-cache serving during outages, Wikipedia matching, and session tokens.
- `npm run verify:catalog` (live): 11 pages → 1,025 species; 14 pages → 1,351 Pokémon; both match the snapshot.
- `npm run walkthrough` against the dev server: for Y, Sword and Shield it created a save, found a missing Pokémon by area (Kalos Route 2 Catchable Now; Routes 1–4 with Wild Area excluded; Galar Route 2), marked it caught and stored, checked totals, added it to a team, generated and regenerated its checklist, and checked save comparison and Showdown export. Then it synced twice with no duplicate rows and the unrelated tab preserved, and exported CSV. All checks passed.
- A production build was run with no password (writes → 401) and with `APP_PASSWORD` (wrong password 401, cookie and Bearer writes 201, reads open, read-only banner shown).
- A production server was run with PokéAPI and TCGdex pointed at an unreachable host: browse, Living Dex and Catch Next still work from the snapshot; detail, card and set pages render explicit "unavailable" states instead of errors.

### Still needs live verification

- **Real Google Sheets sync.** No credentials were available. The REST client, JWT signing and sync engine are tested against a mocked HTTP API and the mock spreadsheet. Run one live sync and confirm tab creation, the 403/404 sharing message, and that unrelated tabs stay intact.
- **Visual mobile check on a real phone.** The layout is built mobile-first: sticky header with search and save switcher, bottom tab bar, 36–44px tap targets, S/C/L toggles on every row. All pages were checked by HTTP render only.
- **Wikipedia summaries** depend on article titles at runtime and are not exercised by the tests (`DISABLE_WIKIPEDIA=1` there).

## Known data gaps

**Pokémon Y**
- PokéAPI's **Friend Safari** data is partial (388 slot rows; e.g. no Diglett or Purrloin). Species found only there may show as *breed* (from an obtainable evolution) or *not in source data*.
- **Mega Stones**: 30 stones curated from Serebii, 12 marked *unknown*. Unconfirmed: whether Charizardite X and both Mewtwonites are Y-available, some postgame timings, and the 8–9 PM window for found stones. Latiasite/Latiosite are event-only. Shown as *unknown*, never guessed.
- The curated Jaw/Sail fossil choice is marked *unknown* (the source didn't state it's exclusive). Event mythicals (Diancie, Hoopa, Volcanion) show *unknown*.
- Evolution methods come from PokéAPI across all games and may include later-game methods; this is noted in the UI.
- **Hidden Abilities** are marked *unknown* legality (availability via hordes/Friend Safari isn't modeled).

**Sword / Shield**
- Encounters (including DLC, Max Raids, weather and NPC trades) come from PokéAPI. Raid dens are collapsed per location and star ratings listed.
- Species outside the Galar/IoA/CT dexes are flagged *HOME eligibility not verified*. Zarude (event) shows *unknown*.
- Item checks use PokéAPI generation data and say *acquisition location not tracked*. Gigantamax isn't modeled in teams or export.

**Forms & shinies**
- Collectible forms are PokéAPI forms introduced by that game, minus battle-only, Mega, Gigantamax, Totem and cap forms. Per-form availability is confirmed only when encounter data includes that form. Gender differences aren't tracked.

**Team builder**
- Type analysis models only abilities with exact type effects: Levitate, Flash Fire, Water Absorb, Storm Drain, Dry Skin, Volt Absorb, Lightning Rod, Motor Drive, Sap Sipper, Thick Fat, Heatproof, Wonder Guard. Others are listed as *not modeled*.

**Cards**
- TCGdex coverage varies by set: the set page labels “lists X of Y cards” and missing images. Variant options come from TCGdex flags when present, otherwise *Normal*. Prices aren't shown.

## Project layout

```
src/lib/          domain logic (no React): db, catalog, acquisition, progress, dexview, teams,
                  typechart, showdown, sheets/{client,mock,sync}, cards, providers/*, auth
src/app/          pages (all dynamic) and api/* route handlers
scripts/          build-snapshot, seed, walkthrough, verify-catalog
data/snapshot/    PokéAPI-derived catalog (committed)
data/curated/     sourced supplements (committed)
tests/            Vitest suite
```
