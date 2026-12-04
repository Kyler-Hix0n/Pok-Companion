/**
 * Live check that PokéAPI pagination is followed to the end and that the bundled
 * snapshot still covers the full species catalog.   npm run verify:catalog
 */
import fs from "node:fs";
import path from "node:path";
import { fetchJson, paginate } from "../src/lib/http";

async function main() {
  const meta = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/snapshot/meta.json"), "utf8"));
  for (const [resource, snap] of [["pokemon-species", meta.speciesCount], ["pokemon", meta.pokemonCount]] as const) {
    const r = await paginate(`https://pokeapi.co/api/v2/${resource}?limit=100`, (u) => fetchJson(u));
    const ok = r.results.length === r.count;
    console.log(`${resource}: followed ${r.pages} pages → ${r.results.length} results; provider count ${r.count}; snapshot ${snap} ${ok && r.count === snap ? "✓" : "✗"}`);
    if (!ok) process.exitCode = 1;
    if (r.count !== snap) console.log(`  Snapshot is out of date — run npm run data:snapshot`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
