// First-class game definitions. Everything game-specific keys off these.

export type GameKey = "y" | "sword" | "shield";
export type DlcKey = "ioa" | "ct";

export interface DexDef {
  key: string; // our key
  source: string; // PokéAPI pokedex name
  label: string;
  dlc?: DlcKey;
  maxSpecies?: number; // National Gen VI = 1..721
}

export interface GameDef {
  key: GameKey;
  name: string;
  short: string;
  versionGroup: string;
  counterpart: "x" | "sword" | "shield";
  counterpartName: string;
  gen: number;
  region: "kalos" | "galar";
  dexes: DexDef[];
  hasDlc: boolean;
  hasMega: boolean;
  accent: string;
}

export const GAMES: Record<GameKey, GameDef> = {
  y: {
    key: "y",
    name: "Pokémon Y",
    short: "Y",
    versionGroup: "x-y",
    counterpart: "x",
    counterpartName: "Pokémon X",
    gen: 6,
    region: "kalos",
    dexes: [
      { key: "kalos-central", source: "kalos-central", label: "Central Kalos" },
      { key: "kalos-coastal", source: "kalos-coastal", label: "Coastal Kalos" },
      { key: "kalos-mountain", source: "kalos-mountain", label: "Mountain Kalos" },
      { key: "national-6", source: "national", label: "National (Gen VI)", maxSpecies: 721 },
    ],
    hasDlc: false,
    hasMega: true,
    accent: "#c0392b",
  },
  sword: {
    key: "sword",
    name: "Pokémon Sword",
    short: "Sword",
    versionGroup: "sword-shield",
    counterpart: "shield",
    counterpartName: "Pokémon Shield",
    gen: 8,
    region: "galar",
    dexes: [
      { key: "galar", source: "galar", label: "Galar" },
      { key: "isle-of-armor", source: "isle-of-armor", label: "Isle of Armor", dlc: "ioa" },
      { key: "crown-tundra", source: "crown-tundra", label: "Crown Tundra", dlc: "ct" },
    ],
    hasDlc: true,
    hasMega: false,
    accent: "#1e88e5",
  },
  shield: {
    key: "shield",
    name: "Pokémon Shield",
    short: "Shield",
    versionGroup: "sword-shield",
    counterpart: "sword",
    counterpartName: "Pokémon Sword",
    gen: 8,
    region: "galar",
    dexes: [
      { key: "galar", source: "galar", label: "Galar" },
      { key: "isle-of-armor", source: "isle-of-armor", label: "Isle of Armor", dlc: "ioa" },
      { key: "crown-tundra", source: "crown-tundra", label: "Crown Tundra", dlc: "ct" },
    ],
    hasDlc: true,
    hasMega: false,
    accent: "#d81b60",
  },
};

export const GAME_KEYS = Object.keys(GAMES) as GameKey[];
export const isGameKey = (v: unknown): v is GameKey => typeof v === "string" && v in GAMES;

export const DLC_NAMES: Record<DlcKey, string> = { ioa: "The Isle of Armor", ct: "The Crown Tundra" };

/**
 * Wild Area locations (PokéAPI slugs). Source: https://bulbapedia.bulbagarden.net/wiki/Wild_Area
 * Used for the "exclude Wild Area" filter in Sword/Shield.
 */
export const WILD_AREA_LOCATIONS = new Set([
  "meetup-spot", "rolling-fields", "dappled-grove", "watchtower-ruins", "east-lake-axewell", "west-lake-axewell",
  "axews-eye", "south-lake-miloch", "giants-seat", "north-lake-miloch", "motostoke-riverbank", "bridge-field",
  "stony-wilderness", "dusty-bowl", "giants-mirror", "hammerlocke-hills", "giants-cap", "lake-of-outrage",
]);

export const GALAR_EARLY_ROUTES = ["galar-route-1", "galar-route-2", "galar-route-3", "galar-route-4"];

// Chronological version-group order, used to decide whether a form exists yet in a game.
export const VERSION_GROUP_ORDER = [
  "red-blue", "yellow", "gold-silver", "crystal", "ruby-sapphire", "emerald", "firered-leafgreen", "colosseum", "xd",
  "diamond-pearl", "platinum", "heartgold-soulsilver", "black-white", "black-2-white-2", "x-y",
  "omega-ruby-alpha-sapphire", "sun-moon", "ultra-sun-ultra-moon", "lets-go-pikachu-lets-go-eevee", "sword-shield",
  "the-isle-of-armor", "the-crown-tundra", "brilliant-diamond-and-shining-pearl", "legends-arceus", "scarlet-violet",
  "the-teal-mask", "the-indigo-disk",
];
export const LAST_VG_FOR_GAME: Record<GameKey, string> = { y: "x-y", sword: "the-crown-tundra", shield: "the-crown-tundra" };
