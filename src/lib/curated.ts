import fs from "node:fs";
import path from "node:path";
import type { Species } from "./catalog";

// Small, hand-curated supplements to PokéAPI. Every entry carries a source URL.
// Fields that sources didn't confirm are null and shown as "unknown" in the UI.

export interface CuratedGift {
  pokemon: string;
  method: "gift" | "static" | "fossil" | "npc-trade";
  location: string | null;
  locationName: string | null;
  requirement: string | null;
  postgame: boolean | null;
  choiceGroup: string | null;
  source: string;
  confidence: "confirmed" | "unknown";
  notes?: string;
  versions?: string[]; // defaults to ["x","y"]
}

export interface MegaStone {
  item: string;
  megaPokemon: string;
  availableInY: boolean | null;
  location: string | null;
  requirement: string | null;
  postgame: boolean | null;
  eventOnly: boolean;
  source: string;
  confidence: "confirmed" | "unknown";
  notes?: string;
}

const dir = () => path.join(process.cwd(), "data", "curated");
const g = globalThis as unknown as { __curated?: { gifts: CuratedGift[]; megas: MegaStone[] } };

// X-only fossils (Serebii Pokédex pages); recorded so Y saves see them as X exclusives.
const X_ONLY: CuratedGift[] = [
  { pokemon: "lileep", method: "fossil", location: "ambrette-town", locationName: "Ambrette Town (Fossil Lab)", requirement: "Revive a Root Fossil (X only)", postgame: null, choiceGroup: null, source: "https://www.serebii.net/pokedex-xy/345.shtml", confidence: "confirmed", versions: ["x"] },
  { pokemon: "anorith", method: "fossil", location: "ambrette-town", locationName: "Ambrette Town (Fossil Lab)", requirement: "Revive a Claw Fossil (X only)", postgame: null, choiceGroup: null, source: "https://www.serebii.net/pokedex-xy/347.shtml", confidence: "confirmed", versions: ["x"] },
];

function data() {
  if (g.__curated) return g.__curated;
  const read = <T,>(f: string): T[] => {
    try {
      return JSON.parse(fs.readFileSync(path.join(dir(), f), "utf8"));
    } catch {
      return [];
    }
  };
  g.__curated = { gifts: [...read<CuratedGift>("y_gifts_static.json"), ...X_ONLY], megas: read<MegaStone>("y_mega_stones.json") };
  return g.__curated;
}

export function curatedGiftsFor(version: string, s: Species): CuratedGift[] {
  if (version !== "x" && version !== "y") return [];
  const slugs = new Set(s.varieties.map((v) => v.slug).concat(s.slug));
  return data().gifts.filter((c) => slugs.has(c.pokemon) && (c.versions ?? ["x", "y"]).includes(version));
}

export const megaStones = () => data().megas;
export const megaStoneForForm = (megaPokemon: string) => data().megas.find((m) => m.megaPokemon === megaPokemon);
export const megaStoneByItem = (item: string) => data().megas.find((m) => m.item === item);
