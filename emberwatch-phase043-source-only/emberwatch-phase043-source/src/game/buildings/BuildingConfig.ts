import { WORLD } from "../config";
import type { ResourceCost } from "../economy/EconomyConfig";

export type BuildingKind =
  | "farm"
  | "lumber"
  | "quarry"
  | "archerTower"
  | "guardPost"
  | "storage"
  | "workshop"
  | "wall";

export interface BuildingLevelSpec {
  name: string;
  cost: ResourceCost;
  maxHp: number;
  buildSeconds: number;
  slots: number;
  summary: string;
}

export interface BuildingSpec {
  kind: BuildingKind;
  label: string;
  width: number;
  height: number;
  role: "farmer" | "lumberjack" | "worker" | "archer" | "guard" | null;
  levels: readonly BuildingLevelSpec[];
}

export const BUILDINGS: Record<BuildingKind, BuildingSpec> = {
  farm: {
    kind: "farm", label: "Farm", width: 64, height: 34, role: "farmer",
    levels: [
      { name: "Wheat Patch", cost: { coins: 15, wood: 10 }, maxHp: 90, buildSeconds: 6, slots: 1, summary: "+5 Food, +2 Pop" },
      { name: "Homestead Farm", cost: { coins: 30, wood: 18, stone: 6 }, maxHp: 140, buildSeconds: 8, slots: 2, summary: "+8 Food, +4 Pop" },
      { name: "Royal Granary Farm", cost: { coins: 55, wood: 26, stone: 14 }, maxHp: 200, buildSeconds: 10, slots: 2, summary: "+12 Food, +6 Pop" },
    ],
  },
  lumber: {
    kind: "lumber", label: "Lumber Camp", width: 58, height: 46, role: "lumberjack",
    levels: [
      { name: "Woodcutter Shed", cost: { coins: 15, wood: 8 }, maxHp: 100, buildSeconds: 6, slots: 1, summary: "+5 Wood/trip" },
      { name: "Sawmill Camp", cost: { coins: 28, wood: 14, stone: 8 }, maxHp: 150, buildSeconds: 8, slots: 2, summary: "+8 Wood/trip" },
      { name: "Timber Yard", cost: { coins: 50, wood: 20, stone: 16 }, maxHp: 210, buildSeconds: 10, slots: 2, summary: "+12 Wood/trip" },
    ],
  },
  quarry: {
    kind: "quarry", label: "Stone Quarry", width: 60, height: 48, role: "worker",
    levels: [
      { name: "Stone Pit", cost: { coins: 18, wood: 14 }, maxHp: 120, buildSeconds: 7, slots: 1, summary: "+4 Stone/trip" },
      { name: "Masons Quarry", cost: { coins: 34, wood: 20, stone: 8 }, maxHp: 180, buildSeconds: 9, slots: 2, summary: "+7 Stone/trip" },
      { name: "Deep Quarry", cost: { coins: 60, wood: 24, stone: 18 }, maxHp: 250, buildSeconds: 11, slots: 2, summary: "+10 Stone/trip" },
    ],
  },
  archerTower: {
    kind: "archerTower", label: "Archer Tower", width: 40, height: 86, role: "archer",
    levels: [
      { name: "Timber Tower", cost: { coins: 20, wood: 16, stone: 4 }, maxHp: 140, buildSeconds: 7, slots: 1, summary: "1 Archer, 190 rng" },
      { name: "Stone Watchtower", cost: { coins: 38, wood: 12, stone: 18 }, maxHp: 240, buildSeconds: 9, slots: 2, summary: "2 Archers, 235 rng" },
      { name: "Royal Bastion", cost: { coins: 68, wood: 16, stone: 30 }, maxHp: 360, buildSeconds: 11, slots: 2, summary: "2 Archers, 280 rng" },
    ],
  },
  guardPost: {
    kind: "guardPost", label: "Guard Post", width: 54, height: 48, role: "guard",
    levels: [
      { name: "Watch Tent", cost: { coins: 20, wood: 12, stone: 6 }, maxHp: 130, buildSeconds: 7, slots: 1, summary: "1 Guard patrol" },
      { name: "Stone Barracks", cost: { coins: 40, wood: 14, stone: 18 }, maxHp: 220, buildSeconds: 9, slots: 2, summary: "2 Guards, +armor" },
      { name: "Knights Hall", cost: { coins: 70, wood: 18, stone: 30 }, maxHp: 320, buildSeconds: 11, slots: 3, summary: "3 Guards, elite" },
    ],
  },
  storage: {
    kind: "storage", label: "Storage", width: 58, height: 48, role: null,
    levels: [
      { name: "Timber Barn", cost: { coins: 18, wood: 14, stone: 4 }, maxHp: 130, buildSeconds: 6, slots: 0, summary: "+60W +50S +50F cap" },
      { name: "Stone Storehouse", cost: { coins: 36, wood: 16, stone: 16 }, maxHp: 220, buildSeconds: 8, slots: 0, summary: "+120W +100S +100F" },
      { name: "Royal Vault", cost: { coins: 64, wood: 20, stone: 28 }, maxHp: 320, buildSeconds: 10, slots: 0, summary: "+180W +150S +150F" },
    ],
  },
  workshop: {
    kind: "workshop", label: "Workshop", width: 60, height: 52, role: "worker",
    levels: [
      { name: "Smithy Forge", cost: { coins: 24, wood: 14, stone: 10 }, maxHp: 140, buildSeconds: 7, slots: 1, summary: "Unlocks T1-2 Gear" },
      { name: "Master Foundry", cost: { coins: 50, wood: 18, stone: 22 }, maxHp: 230, buildSeconds: 9, slots: 1, summary: "Unlocks T3 Gear" },
      { name: "Royal Armory", cost: { coins: 85, wood: 22, stone: 34 }, maxHp: 330, buildSeconds: 11, slots: 1, summary: "+40% build/repair" },
    ],
  },
  wall: {
    kind: "wall", label: "Wall", width: 30, height: 60, role: null,
    levels: [
      { name: "Wooden Wall", cost: { coins: 12, wood: 14 }, maxHp: 130, buildSeconds: 5, slots: 0, summary: "Blocks raiders (130 HP)" },
      { name: "Stone Wall", cost: { coins: 25, wood: 8, stone: 18 }, maxHp: 270, buildSeconds: 7, slots: 0, summary: "Fortified (270 HP)" },
      { name: "Reinforced Wall", cost: { coins: 45, wood: 10, stone: 32 }, maxHp: 460, buildSeconds: 9, slots: 0, summary: "Bastion (460 HP)" },
    ],
  },
};

export const BUILDING_LIST: BuildingKind[] = [
  "wall", "archerTower", "lumber", "farm", "quarry", "guardPost", "storage", "workshop",
];

export interface BuildSiteSpec {
  id: string;
  x: number;
  side: "west" | "east";
  recommended: BuildingKind;
  allowed: readonly BuildingKind[];
}

const SETTLEMENT_ALL: readonly BuildingKind[] = [
  "farm", "lumber", "quarry", "storage", "workshop", "guardPost", "archerTower", "wall",
];
const DEFENSE_WALL: readonly BuildingKind[] = ["wall", "archerTower"];
const DEFENSE_TOWER: readonly BuildingKind[] = ["archerTower", "guardPost", "wall"];

/** Eleven non-overlapping construction plots flanking the castle, clear of all 31 treasures and 9 practice objects. */
export const BUILD_SITES: readonly BuildSiteSpec[] = [
  { id: "wall_w", x: WORLD.castleX - 824, side: "west", recommended: "wall", allowed: DEFENSE_WALL },
  { id: "tower_w", x: WORLD.castleX - 736, side: "west", recommended: "archerTower", allowed: DEFENSE_TOWER },
  { id: "quarry_w", x: WORLD.castleX - 656, side: "west", recommended: "quarry", allowed: SETTLEMENT_ALL },
  { id: "farm_w", x: WORLD.castleX - 548, side: "west", recommended: "farm", allowed: SETTLEMENT_ALL },
  { id: "inner_w", x: WORLD.castleX - 270, side: "west", recommended: "storage", allowed: SETTLEMENT_ALL },
  { id: "inner_e", x: WORLD.castleX + 298, side: "east", recommended: "workshop", allowed: SETTLEMENT_ALL },
  { id: "lumber_e", x: WORLD.castleX + 500, side: "east", recommended: "lumber", allowed: SETTLEMENT_ALL },
  { id: "guard_e", x: WORLD.castleX + 668, side: "east", recommended: "guardPost", allowed: SETTLEMENT_ALL },
  { id: "farm_e", x: WORLD.castleX + 780, side: "east", recommended: "farm", allowed: SETTLEMENT_ALL },
  { id: "tower_e", x: WORLD.castleX + 966, side: "east", recommended: "archerTower", allowed: DEFENSE_TOWER },
  { id: "wall_e", x: WORLD.castleX + 1072, side: "east", recommended: "wall", allowed: DEFENSE_WALL },
];

export const TOWER_RANGE = [190, 235, 280] as const;
export const TOWER_ARROW_DAMAGE = [16, 22, 30] as const;
