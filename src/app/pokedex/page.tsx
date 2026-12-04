import { Suspense } from "react";
import { pokedexIndex } from "@/lib/pokedex-index";
import { catalog } from "@/lib/catalog";
import { PokedexSearch } from "./PokedexSearch";

export const dynamic = "force-dynamic";

export default function PokedexPage() {
  const rows = pokedexIndex();
  const meta = catalog().meta;
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h1 className="h1">Pokédex</h1>
        <span className="text-xs text-muted">Catalog: PokéAPI · {new Date(meta.generatedAt).toLocaleDateString()}</span>
      </div>
      <Suspense>
        <PokedexSearch rows={rows} total={rows.length} />
      </Suspense>
    </div>
  );
}
