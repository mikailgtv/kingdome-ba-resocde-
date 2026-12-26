import { clamp } from "../core/math";
import type { CastleProgression } from "../progression/CastleProgression";
import { ECONOMY, formatMissing, type ResourceBag, type ResourceCost } from "./EconomyConfig";

export type ResourceKind = keyof ResourceBag;

export interface ResourceSave {
  wood: number;
  stone: number;
  food: number;
}

/**
 * Central storage & resource ledger. Coins live on CastleProgression so the existing
 * 435-coin treasure system and 4 castle tiers share one single source of truth.
 */
export class ResourceStore {
  private bag: ResourceBag = { ...ECONOMY.initial };
  private caps: ResourceBag = { ...ECONOMY.baseCap };

  constructor(private kingdom: CastleProgression) {}

  get coins() { return this.kingdom.coins; }
  get wood() { return this.bag.wood; }
  get stone() { return this.bag.stone; }
  get food() { return this.bag.food; }
  get capacity(): Readonly<ResourceBag> { return this.caps; }

  updateCaps(castleLevel: number, storageLevelsTotal: number) {
    const extra = Math.max(0, castleLevel - 1);
    this.caps.wood = ECONOMY.baseCap.wood + extra * ECONOMY.castleCapBonus.wood + storageLevelsTotal * ECONOMY.storageCapBonus.wood;
    this.caps.stone = ECONOMY.baseCap.stone + extra * ECONOMY.castleCapBonus.stone + storageLevelsTotal * ECONOMY.storageCapBonus.stone;
    this.caps.food = ECONOMY.baseCap.food + extra * ECONOMY.castleCapBonus.food + storageLevelsTotal * ECONOMY.storageCapBonus.food;
    this.bag.wood = clamp(this.bag.wood, 0, this.caps.wood);
    this.bag.stone = clamp(this.bag.stone, 0, this.caps.stone);
    this.bag.food = clamp(this.bag.food, 0, this.caps.food);
  }

  canAfford(cost: ResourceCost): boolean {
    return (
      this.kingdom.coins >= (cost.coins ?? 0) &&
      this.bag.wood >= (cost.wood ?? 0) &&
      this.bag.stone >= (cost.stone ?? 0) &&
      this.bag.food >= (cost.food ?? 0)
    );
  }

  missing(cost: ResourceCost): string {
    return formatMissing(cost, this.kingdom.coins, this.bag);
  }

  spend(cost: ResourceCost): boolean {
    if (!this.canAfford(cost)) return false;
    if (cost.coins) this.kingdom.spendCoins(cost.coins);
    if (cost.wood) this.bag.wood = Math.max(0, this.bag.wood - cost.wood);
    if (cost.stone) this.bag.stone = Math.max(0, this.bag.stone - cost.stone);
    if (cost.food) this.bag.food = Math.max(0, this.bag.food - cost.food);
    return true;
  }

  addCoins(amount: number) {
    if (amount > 0) this.kingdom.addCoins(Math.floor(amount));
  }

  deposit(kind: ResourceKind, amount: number): number {
    if (amount <= 0) return 0;
    const before = this.bag[kind];
    this.bag[kind] = clamp(before + Math.floor(amount), 0, this.caps[kind]);
    return this.bag[kind] - before;
  }

  restore(saved?: Partial<ResourceSave>, castleLevel = 1) {
    if (!saved) {
      // Smooth migration for Phase 03 saves: provide sensible pioneer materials scaled gently by castle tier.
      const bonus = Math.max(0, castleLevel - 1);
      this.bag = {
        wood: clamp(ECONOMY.initial.wood + bonus * 12, 0, this.caps.wood),
        stone: clamp(ECONOMY.initial.stone + bonus * 10, 0, this.caps.stone),
        food: clamp(ECONOMY.initial.food + bonus * 8, 0, this.caps.food),
      };
      return;
    }
    const clean = (v: unknown, fallback: number, max: number) =>
      typeof v === "number" && Number.isFinite(v) && v >= 0 ? clamp(Math.floor(v), 0, max) : fallback;
    this.bag = {
      wood: clean(saved.wood, ECONOMY.initial.wood, this.caps.wood),
      stone: clean(saved.stone, ECONOMY.initial.stone, this.caps.stone),
      food: clean(saved.food, ECONOMY.initial.food, this.caps.food),
    };
  }

  snapshot(): ResourceSave {
    return { wood: this.bag.wood, stone: this.bag.stone, food: this.bag.food };
  }
}
