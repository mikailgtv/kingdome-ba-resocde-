import { clamp } from "../core/math";
import type { ResourceCost } from "../economy/EconomyConfig";

export type GearKey = "sword" | "shield" | "armor" | "mastery";

export interface GearTier {
  name: string;
  desc: string;
  cost: ResourceCost;
  /** Minimum Workshop level required (0 = available immediately, 1+ = needs Workshop). */
  workshop: number;
}

export const GEAR_TIERS: Record<GearKey, readonly GearTier[]> = {
  sword: [
    { name: "Iron Blade", desc: "24 dmg / 55 wave", cost: {}, workshop: 0 },
    { name: "Tempered Steel", desc: "34 dmg / 76 wave", cost: { coins: 22, wood: 6, stone: 8 }, workshop: 1 },
    { name: "Sunforged Blade", desc: "46 dmg / 102 wave", cost: { coins: 45, wood: 10, stone: 18 }, workshop: 1 },
    { name: "Royal Runeblade", desc: "62 dmg / 132 wave", cost: { coins: 85, wood: 14, stone: 30 }, workshop: 2 },
  ],
  shield: [
    { name: "Oak Kite", desc: "75% block / 3 poise", cost: {}, workshop: 0 },
    { name: "Iron Kite", desc: "82% block / 5 poise", cost: { coins: 20, wood: 10, stone: 6 }, workshop: 1 },
    { name: "Gilded Bulwark", desc: "88% block / 7 poise", cost: { coins: 42, wood: 14, stone: 16 }, workshop: 1 },
    { name: "Royal Aegis", desc: "94% block / 10 poise", cost: { coins: 75, wood: 18, stone: 28 }, workshop: 2 },
  ],
  armor: [
    { name: "Squire Plate", desc: "100 HP / 0% resist", cost: {}, workshop: 0 },
    { name: "Knight Harness", desc: "130 HP / 12% resist", cost: { coins: 25, stone: 10, food: 6 }, workshop: 1 },
    { name: "Paladin Plate", desc: "160 HP / 22% resist", cost: { coins: 50, stone: 20, food: 10 }, workshop: 1 },
    { name: "Sovereign Mail", desc: "195 HP / 32% resist", cost: { coins: 90, stone: 34, food: 15 }, workshop: 2 },
  ],
  mastery: [
    { name: "Royal Strike I", desc: "6.0s cooldown", cost: {}, workshop: 0 },
    { name: "Royal Strike II", desc: "5.0s cooldown", cost: { coins: 24, food: 10 }, workshop: 1 },
    { name: "Royal Strike III", desc: "4.0s cooldown", cost: { coins: 48, food: 16, stone: 10 }, workshop: 1 },
    { name: "Royal Strike IV", desc: "3.2s cooldown", cost: { coins: 80, food: 22, stone: 20 }, workshop: 2 },
  ],
};

export const SWORD_DAMAGE = [24, 34, 46, 62] as const;
export const WAVE_DAMAGE = [55, 76, 102, 132] as const;
export const SHIELD_BLOCK = [0.75, 0.82, 0.88, 0.94] as const;
export const SHIELD_POISE = [3, 5, 7, 10] as const;
export const MAX_HEALTH = [100, 130, 160, 195] as const;
export const ARMOR_RESIST = [0, 0.12, 0.22, 0.32] as const;
export const ROYAL_COOLDOWN = [6.0, 5.0, 4.0, 3.2] as const;

export interface PlayerSave {
  hp: number;
  sword: number;
  shield: number;
  armor: number;
  mastery: number;
}

/** Persistent knight stats, equipment tiers, health, invulnerability and respawn. */
export class PlayerProgression {
  sword = 0;
  shield = 0;
  armor = 0;
  mastery = 0;
  hp: number = MAX_HEALTH[0];
  hurtTimer = 0;
  invuln = 0;
  respawnTimer = 0;
  poiseUsed = 0;
  private regenDelay = 0;
  /** Increments when visuals change so the knight sprite sheet can rebuild once. */
  visualVersion = 0;

  get maxHp() { return MAX_HEALTH[this.armor]; }
  get swordDamage() { return SWORD_DAMAGE[this.sword]; }
  get waveDamage() { return WAVE_DAMAGE[this.sword]; }
  get blockReduction() { return SHIELD_BLOCK[this.shield]; }
  get maxPoise() { return SHIELD_POISE[this.shield]; }
  get armorResist() { return ARMOR_RESIST[this.armor]; }
  get royalCooldown() { return ROYAL_COOLDOWN[this.mastery]; }
  get dead() { return this.respawnTimer > 0; }

  tier(key: GearKey): number {
    return this[key];
  }

  nextTier(key: GearKey): GearTier | null {
    return GEAR_TIERS[key][this[key] + 1] ?? null;
  }

  upgrade(key: GearKey, workshopLevel: number, pay: (cost: ResourceCost) => boolean): boolean {
    const next = this.nextTier(key);
    if (!next || workshopLevel < next.workshop) return false;
    if (!pay(next.cost)) return false;
    const prevMax = this.maxHp;
    this[key]++;
    if (key === "armor") this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMax));
    if (key !== "mastery") this.visualVersion++;
    return true;
  }

  /** @returns actual HP lost, and whether the blow was guarded */
  takeDamage(raw: number, guarded: boolean): { lost: number; blocked: boolean; killed: boolean } {
    if (this.dead || this.invuln > 0) return { lost: 0, blocked: false, killed: false };
    this.regenDelay = 4.5;
    if (guarded && this.poiseUsed < this.maxPoise) {
      this.poiseUsed++;
      const mitigated = Math.max(1, Math.round(raw * (1 - this.blockReduction)));
      this.hp = Math.max(1, this.hp - mitigated);
      this.invuln = 0.45;
      return { lost: mitigated, blocked: true, killed: false };
    }
    const lost = Math.max(1, Math.round(raw * (1 - this.armorResist)));
    this.hp = Math.max(0, this.hp - lost);
    this.hurtTimer = 0.35;
    this.invuln = 0.85;
    if (this.hp <= 0) {
      this.respawnTimer = 2.6;
      return { lost, blocked: false, killed: true };
    }
    return { lost, blocked: false, killed: false };
  }

  /** @returns true on the exact tick the knight finishes respawning */
  update(dt: number, nearCastle: boolean, raidActive: boolean): boolean {
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.regenDelay = Math.max(0, this.regenDelay - dt);
    if (this.poiseUsed > 0 && this.regenDelay <= 0) this.poiseUsed = Math.max(0, this.poiseUsed - dt * 1.5);
    if (this.respawnTimer > 0) {
      this.respawnTimer = Math.max(0, this.respawnTimer - dt);
      if (this.respawnTimer === 0) {
        this.hp = this.maxHp;
        this.invuln = 2.0;
        this.poiseUsed = 0;
        return true;
      }
      return false;
    }
    // Gentle hearth recovery near the castle or out of combat
    if (this.hp < this.maxHp && this.regenDelay <= 0) {
      const rate = nearCastle && !raidActive ? 8 : raidActive ? 1.5 : 3.5;
      this.hp = Math.min(this.maxHp, this.hp + rate * dt);
    }
    return false;
  }

  restore(saved?: Partial<PlayerSave>) {
    if (!saved) return;
    const tier = (v: unknown) => typeof v === "number" && Number.isInteger(v) ? clamp(v, 0, 3) : 0;
    const prev = `${this.sword}:${this.shield}:${this.armor}`;
    this.sword = tier(saved.sword);
    this.shield = tier(saved.shield);
    this.armor = tier(saved.armor);
    this.mastery = tier(saved.mastery);
    this.hp = typeof saved.hp === "number" && Number.isFinite(saved.hp) && saved.hp > 0
      ? clamp(Math.round(saved.hp), 1, this.maxHp) : this.maxHp;
    this.respawnTimer = 0;
    this.invuln = 0;
    if (prev !== `${this.sword}:${this.shield}:${this.armor}`) this.visualVersion++;
  }

  snapshot(): PlayerSave {
    return { hp: Math.round(this.hp), sword: this.sword, shield: this.shield, armor: this.armor, mastery: this.mastery };
  }
}
