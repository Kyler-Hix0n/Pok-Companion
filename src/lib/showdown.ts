import { catalog, defaultVariety, titleCase } from "./catalog";
import { STATS, STAT_LABEL, type StatKey } from "./typechart";

// Converts PokéAPI variety slugs to Pokémon Showdown species names.

const FORM_OVERRIDES: Record<string, string> = {
  "meowstic-male": "Meowstic", "meowstic-female": "Meowstic-F", "indeedee-male": "Indeedee", "indeedee-female": "Indeedee-F",
  "toxtricity-amped": "Toxtricity", "toxtricity-low-key": "Toxtricity-Low-Key", "aegislash-shield": "Aegislash",
  "aegislash-blade": "Aegislash-Blade", "urshifu-single-strike": "Urshifu", "urshifu-rapid-strike": "Urshifu-Rapid-Strike",
  "darmanitan-standard": "Darmanitan", "darmanitan-zen": "Darmanitan-Zen", "darmanitan-galar-standard": "Darmanitan-Galar",
  "darmanitan-galar-zen": "Darmanitan-Galar-Zen", "eiscue-ice": "Eiscue", "eiscue-noice": "Eiscue-Noice",
  "morpeko-full-belly": "Morpeko", "morpeko-hangry": "Morpeko-Hangry", "mimikyu-disguised": "Mimikyu",
  "lycanroc-midday": "Lycanroc", "lycanroc-midnight": "Lycanroc-Midnight", "lycanroc-dusk": "Lycanroc-Dusk",
  "basculin-red-striped": "Basculin", "basculin-blue-striped": "Basculin-Blue-Striped", "giratina-altered": "Giratina",
  "giratina-origin": "Giratina-Origin", "deoxys-normal": "Deoxys", "shaymin-land": "Shaymin", "shaymin-sky": "Shaymin-Sky",
  "tornadus-incarnate": "Tornadus", "thundurus-incarnate": "Thundurus", "landorus-incarnate": "Landorus",
  "keldeo-ordinary": "Keldeo", "keldeo-resolute": "Keldeo-Resolute", "meloetta-aria": "Meloetta",
  "wormadam-plant": "Wormadam", "wormadam-sandy": "Wormadam-Sandy", "wormadam-trash": "Wormadam-Trash",
  "minior-red-meteor": "Minior", "oricorio-baile": "Oricorio", "oricorio-pom-pom": "Oricorio-Pom-Pom",
  "oricorio-pau": "Oricorio-Pa'u", "oricorio-sensu": "Oricorio-Sensu", "zygarde-50": "Zygarde", "zygarde-10": "Zygarde-10%",
  "zygarde-complete": "Zygarde-Complete", "pumpkaboo-average": "Pumpkaboo", "gourgeist-average": "Gourgeist",
  "necrozma-dusk": "Necrozma-Dusk-Mane", "necrozma-dawn": "Necrozma-Dawn-Wings", "wishiwashi-solo": "Wishiwashi",
  "zacian": "Zacian", "zamazenta": "Zamazenta", "calyrex-ice": "Calyrex-Ice", "calyrex-shadow": "Calyrex-Shadow",
  "castform": "Castform", "hoopa": "Hoopa", "hoopa-unbound": "Hoopa-Unbound",
};

export function showdownSpecies(pokemonSlug: string): string {
  if (FORM_OVERRIDES[pokemonSlug]) return FORM_OVERRIDES[pokemonSlug];
  const s = catalog().speciesByPokemon.get(pokemonSlug);
  if (!s) return titleCase(pokemonSlug).replace(/ /g, "-");
  const base = s.name.replace("♀", "-F").replace("♂", "-M");
  if (pokemonSlug === s.slug || pokemonSlug === defaultVariety(s).slug) return base;
  const suffix = pokemonSlug.startsWith(s.slug + "-") ? pokemonSlug.slice(s.slug.length + 1) : pokemonSlug;
  return `${base}-${suffix.split("-").map((p) => p[0].toUpperCase() + p.slice(1)).join("-")}`;
}

/** Mega forms aren't team species in Showdown; the base species holds the stone. */
export function showdownBaseForMega(megaSlug: string): string {
  const s = catalog().speciesByPokemon.get(megaSlug);
  return s ? showdownSpecies(defaultVariety(s).slug) : showdownSpecies(megaSlug);
}

export interface ExportMember {
  pokemon: string; nickname?: string | null; item?: string | null; ability?: string | null; level?: number | null;
  shiny?: boolean; gender?: string | null; nature?: string | null;
  evs: Partial<Record<StatKey, number>>; ivs: Partial<Record<StatKey, number>>; moves: string[];
}

const nameOf = (kind: "items" | "abilities" | "moves", slug?: string | null) => {
  if (!slug) return "";
  const row = catalog()[kind].get(slug);
  return row?.name ?? titleCase(slug);
};

export function toShowdown(members: ExportMember[]): string {
  return members
    .map((m) => {
      const species = showdownSpecies(m.pokemon);
      const g = m.gender === "M" || m.gender === "F" ? ` (${m.gender})` : "";
      let head = m.nickname ? `${m.nickname} (${species})${g}` : `${species}${g}`;
      if (m.item) head += ` @ ${nameOf("items", m.item)}`;
      const lines = [head];
      if (m.ability) lines.push(`Ability: ${nameOf("abilities", m.ability)}`);
      if (m.level && m.level !== 100) lines.push(`Level: ${m.level}`);
      if (m.shiny) lines.push("Shiny: Yes");
      const evs = STATS.filter((s) => (m.evs[s] ?? 0) > 0).map((s) => `${m.evs[s]} ${STAT_LABEL[s]}`);
      if (evs.length) lines.push(`EVs: ${evs.join(" / ")}`);
      if (m.nature) lines.push(`${m.nature} Nature`);
      const ivs = STATS.filter((s) => m.ivs[s] !== undefined && m.ivs[s] !== 31).map((s) => `${m.ivs[s]} ${STAT_LABEL[s]}`);
      if (ivs.length) lines.push(`IVs: ${ivs.join(" / ")}`);
      for (const mv of m.moves.filter(Boolean)) lines.push(`- ${nameOf("moves", mv)}`);
      return lines.join("\n");
    })
    .join("\n\n");
}
