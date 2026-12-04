import { json, read } from "@/lib/api";
import { getSpecies, catalog } from "@/lib/catalog";
import { getPokemonDetail } from "@/lib/providers/pokeapi";
import { ValidationError } from "@/lib/progress";
import { learnsetFor, learnMethodText } from "@/lib/teams";
import { isGameKey } from "@/lib/games";

/** Variety detail used by the team builder: abilities + learnset for a game. */
export const GET = read(async (req, ctx: RouteContext<"/api/pokemon/[slug]">) => {
  const slug = (await ctx.params).slug;
  const s = getSpecies(slug);
  if (!s) throw new ValidationError("Unknown Pokémon");
  const game = new URL(req.url).searchParams.get("game");
  const d = await getPokemonDetail(slug);
  const moves = isGameKey(game)
    ? [...learnsetFor(d.data, game).entries()].map(([m, ls]) => ({ slug: m, name: catalog().moves.get(m)?.name ?? m, type: catalog().moves.get(m)?.type, how: learnMethodText(ls) })).sort((a, b) => a.name.localeCompare(b.name))
    : [];
  return json({
    species: { id: s.id, name: s.name, varieties: s.varieties },
    abilities: d.data.abilities.map((a) => ({ ...a, name: catalog().abilities.get(a.slug)?.name ?? a.slug })),
    types: d.data.types, stats: d.data.stats, moves, stale: d.stale,
  });
});
