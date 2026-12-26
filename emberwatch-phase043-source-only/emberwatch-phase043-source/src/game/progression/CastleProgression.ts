import { WORLD } from "../config";
import { Collectibles } from "./Collectibles";

export const TIERS = [
  { name: "Watchtower", cost: 30 },
  { name: "Stone Outpost", cost: 90 },
  { name: "Fortified Keep", cost: 200 },
  { name: "Royal Castle", cost: null },
] as const;

export const BUILD_SECONDS = 1.45;
export const GATE_RANGE = 84;
export interface KingdomSave {
  level: number;
  coins: number;
  collected: string[];
}

/** The whole upgrade transaction and the finite treasure ledger share a save slot. */
export class CastleProgression {
  readonly treasures = new Collectibles();
  private tier = 1;
  private balance = 0;
  progress = 1;

  get level() { return this.tier; }
  get coins() { return this.balance; }
  get cost() { return TIERS[this.tier - 1].cost; }
  get building() { return this.progress < 1; }

  addCoins(amount: number) {
    if (amount > 0 && Number.isFinite(amount)) this.balance += Math.floor(amount);
  }

  spendCoins(amount: number): boolean {
    if (amount <= 0 || !Number.isFinite(amount) || amount > this.balance) return false;
    this.balance -= Math.floor(amount);
    return true;
  }

  near(x: number) {
    return Math.abs(x - WORLD.castleX) <= GATE_RANGE;
  }

  upgrade(x: number) {
    const cost = this.cost;
    if (!this.near(x) || this.building || cost === null || cost > this.balance) return false;
    this.balance -= cost;
    this.tier++;
    this.progress = 0;
    return true;
  }

  update(dt: number, from: number, to: number) {
    this.progress = Math.min(1, this.progress + dt / BUILD_SECONDS);
    const reward = this.treasures.update(dt, from, to);
    this.balance += reward;
    return reward;
  }

  restore(saved?: KingdomSave) {
    if (!saved || !Number.isInteger(saved.level) || saved.level < 1 || saved.level > TIERS.length ||
        !Number.isSafeInteger(saved.coins) || saved.coins < 0 || !Array.isArray(saved.collected)) return;
    this.tier = saved.level;
    this.balance = saved.coins;
    this.treasures.restore(saved.collected);
    this.progress = 1;
  }

  snapshot(): KingdomSave {
    return { level: this.level, coins: this.coins, collected: this.treasures.ids };
  }
}