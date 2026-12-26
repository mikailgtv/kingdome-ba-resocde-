/** Configurable economy rates, starting supplies, storage capacities, and recruitment costs. */
export interface ResourceCost {
  coins?: number;
  wood?: number;
  stone?: number;
  food?: number;
}

export interface ResourceBag {
  wood: number;
  stone: number;
  food: number;
}

export const ECONOMY = {
  initial: { wood: 24, stone: 12, food: 18 } as ResourceBag,
  baseCap: { wood: 80, stone: 60, food: 60 } as ResourceBag,
  castleCapBonus: { wood: 30, stone: 25, food: 20 } as ResourceBag,
  storageCapBonus: { wood: 60, stone: 50, food: 50 } as ResourceBag,
  /** Villager production amounts deposited per completed work trip. */
  yields: {
    lumber: [5, 8, 12],
    quarry: [4, 7, 10],
    farmFood: [5, 8, 12],
    farmDawnCoins: [6, 11, 18],
  },
  /** Dawn victory / survival rewards (scaled by day & raid wave). */
  dawnBaseCoins: 12,
  dawnWaveCoins: 6,
  /** Base max population at Watchtower Lv 1, plus bonuses. */
  basePop: 6,
  popPerCastleLevel: 4,
  popPerFarmLevel: 2,
  maxPopHardCap: 24,
} as const;

export function formatMissing(cost: ResourceCost, coins: number, bag: ResourceBag): string {
  const parts: string[] = [];
  if ((cost.coins ?? 0) > coins) parts.push(`${(cost.coins ?? 0) - coins} Coins`);
  if ((cost.wood ?? 0) > bag.wood) parts.push(`${(cost.wood ?? 0) - bag.wood} Wood`);
  if ((cost.stone ?? 0) > bag.stone) parts.push(`${(cost.stone ?? 0) - bag.stone} Stone`);
  if ((cost.food ?? 0) > bag.food) parts.push(`${(cost.food ?? 0) - bag.food} Food`);
  return parts.length ? `Need ${parts.join(", ")}` : "";
}
