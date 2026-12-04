import { catalog, gameSpeciesIds } from "./catalog";
import { obtainableIn } from "./acquisition";

export interface IndexRow {
  id: number; slug: string; name: string; gen: number; types: string[]; pokemonId: number;
  forms: { slug: string; label: string; types: string[]; id: number }[];
  dex: { kalos: boolean; galar: boolean }; // in regional dexes
  ob: { y: boolean; sword: boolean; shield: boolean }; // confirmed obtainable (encounter/evolution/breeding data)
}

const g = globalThis as unknown as { __pdxIndex?: IndexRow[] };

/** Compact, filterable index of the full species catalog (computed once per process). */
export function pokedexIndex(): IndexRow[] {
  if (g.__pdxIndex) return g.__pdxIndex;
  const kalos = new Set<number>();
  for (const k of ["kalos-central", "kalos-coastal", "kalos-mountain"]) for (const [, id] of catalog().dexes[k].entries) kalos.add(id);
  const galar = gameSpeciesIds("sword");
  const full = { ioa: true, ct: true };
  g.__pdxIndex = catalog().species.map((s) => {
    const def = s.varieties.find((v) => v.isDefault) ?? s.varieties[0];
    return {
      id: s.id, slug: s.slug, name: s.name, gen: s.gen, types: def.types, pokemonId: def.id,
      forms: s.varieties.filter((v) => v !== def).map((v) => ({ slug: v.slug, label: v.slug.slice(s.slug.length + 1).replace(/-/g, " ") || v.slug, types: v.types, id: v.id })),
      dex: { kalos: kalos.has(s.id), galar: galar.has(s.id) },
      ob: {
        y: s.id <= 721 && obtainableIn(s.id, "y"),
        sword: obtainableIn(s.id, "sword", full),
        shield: obtainableIn(s.id, "shield", full),
      },
    };
  });
  return g.__pdxIndex;
}
