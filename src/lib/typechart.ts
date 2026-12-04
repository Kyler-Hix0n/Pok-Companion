// Gen VI+ type chart (identical for X/Y and Sword/Shield).
export const TYPES = [
  "normal", "fire", "water", "electric", "grass", "ice", "fighting", "poison", "ground",
  "flying", "psychic", "bug", "rock", "ghost", "dragon", "dark", "steel", "fairy",
] as const;
export type TypeName = (typeof TYPES)[number];

// attacker -> defender -> multiplier (only non-1 entries)
const CHART: Record<TypeName, Partial<Record<TypeName, number>>> = {
  normal: { rock: 0.5, ghost: 0, steel: 0.5 },
  fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  grass: { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
  ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
  poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
  ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug: { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
  rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
  dragon: { dragon: 2, steel: 0.5, fairy: 0 },
  dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
  steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
  fairy: { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
};

export const effectiveness = (atk: TypeName, defTypes: string[]) =>
  defTypes.reduce((m, d) => m * (CHART[atk][d as TypeName] ?? 1), 1);

/**
 * Abilities whose defensive type interaction we model exactly.
 * Anything not listed is ignored (and flagged "not modeled" in the UI).
 */
export const MODELED_ABILITIES: Record<string, { note: string; apply: (atk: TypeName, m: number) => number }> = {
  levitate: { note: "Immune to Ground", apply: (a, m) => (a === "ground" ? 0 : m) },
  "flash-fire": { note: "Immune to Fire", apply: (a, m) => (a === "fire" ? 0 : m) },
  "water-absorb": { note: "Immune to Water", apply: (a, m) => (a === "water" ? 0 : m) },
  "storm-drain": { note: "Immune to Water", apply: (a, m) => (a === "water" ? 0 : m) },
  "dry-skin": { note: "Immune to Water; Fire ×1.25", apply: (a, m) => (a === "water" ? 0 : a === "fire" ? m * 1.25 : m) },
  "volt-absorb": { note: "Immune to Electric", apply: (a, m) => (a === "electric" ? 0 : m) },
  "lightning-rod": { note: "Immune to Electric", apply: (a, m) => (a === "electric" ? 0 : m) },
  "motor-drive": { note: "Immune to Electric", apply: (a, m) => (a === "electric" ? 0 : m) },
  "sap-sipper": { note: "Immune to Grass", apply: (a, m) => (a === "grass" ? 0 : m) },
  "thick-fat": { note: "Fire & Ice ×0.5", apply: (a, m) => (a === "fire" || a === "ice" ? m * 0.5 : m) },
  heatproof: { note: "Fire ×0.5", apply: (a, m) => (a === "fire" ? m * 0.5 : m) },
  "wonder-guard": { note: "Only super-effective hits land", apply: (_a, m) => (m > 1 ? m : 0) },
};

export interface MemberTyping { label: string; types: string[]; ability?: string | null }

export interface TeamTypeRow {
  type: TypeName;
  perMember: { label: string; mult: number }[];
  weak: number; resist: number; immune: number;
}

export function teamDefense(members: MemberTyping[]): TeamTypeRow[] {
  return TYPES.map((atk) => {
    const perMember = members.map((mb) => {
      let m = effectiveness(atk, mb.types);
      const ab = mb.ability ? MODELED_ABILITIES[mb.ability] : undefined;
      if (ab) m = ab.apply(atk, m);
      return { label: mb.label, mult: m };
    });
    return {
      type: atk,
      perMember,
      weak: perMember.filter((p) => p.mult > 1).length,
      resist: perMember.filter((p) => p.mult > 0 && p.mult < 1).length,
      immune: perMember.filter((p) => p.mult === 0).length,
    };
  });
}

export const TYPE_COLORS: Record<string, string> = {
  normal: "#9fa19f", fire: "#e62829", water: "#2980ef", electric: "#fac000", grass: "#3fa129", ice: "#3dcef3",
  fighting: "#ff8000", poison: "#9141cb", ground: "#915121", flying: "#81b9ef", psychic: "#ef4179", bug: "#91a119",
  rock: "#afa981", ghost: "#704170", dragon: "#5060e1", dark: "#624d4e", steel: "#60a1b8", fairy: "#ef70ef",
};

// ------------------------------------------------------------------ natures
export const NATURES: Record<string, { up?: string; down?: string }> = {
  Hardy: {}, Lonely: { up: "atk", down: "def" }, Brave: { up: "atk", down: "spe" }, Adamant: { up: "atk", down: "spa" },
  Naughty: { up: "atk", down: "spd" }, Bold: { up: "def", down: "atk" }, Docile: {}, Relaxed: { up: "def", down: "spe" },
  Impish: { up: "def", down: "spa" }, Lax: { up: "def", down: "spd" }, Timid: { up: "spe", down: "atk" },
  Hasty: { up: "spe", down: "def" }, Serious: {}, Jolly: { up: "spe", down: "spa" }, Naive: { up: "spe", down: "spd" },
  Modest: { up: "spa", down: "atk" }, Mild: { up: "spa", down: "def" }, Quiet: { up: "spa", down: "spe" }, Bashful: {},
  Rash: { up: "spa", down: "spd" }, Calm: { up: "spd", down: "atk" }, Gentle: { up: "spd", down: "def" },
  Sassy: { up: "spd", down: "spe" }, Careful: { up: "spd", down: "spa" }, Quirky: {},
};

export const STATS = ["hp", "atk", "def", "spa", "spd", "spe"] as const;
export type StatKey = (typeof STATS)[number];
export const STAT_LABEL: Record<StatKey, string> = { hp: "HP", atk: "Atk", def: "Def", spa: "SpA", spd: "SpD", spe: "Spe" };
