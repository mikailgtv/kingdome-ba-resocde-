import { WORLD } from "../config";

// Durations and cooldown are real seconds, never accelerated by the sky clock.
export const COMBAT = {
  guard: { raise: 0.15, lower: 0.11 },
  attack: { duration: 0.62, hit: 0.29, reach: 34 },
  heavy: { duration: 0.88, hit: 0.44, reach: 42 },
  royal: { duration: 1.04, hit: 0.47, reach: 118, travel: 0.42, cooldown: 6 },
  dodge: { duration: 0.34, invuln: 0.22, distance: 58 },
  practice: { approach: 22, restore: 18, hitsToBreak: 2 },
};

/** Stamina economy: every exertion costs, recovery depends on stance. */
export const STAMINA = {
  max: 100,
  regen: 26,
  regenGuard: 9,
  lightCost: 12,
  heavyCost: 25,
  dodgeCost: 22,
  royalCost: 35,
  /** Below this, heavy/royal/dodge lock until the knight catches his breath. */
  exhaustLock: 30,
  heavyDamage: 2.2,
  heavyKnockback: 175,
};

/** Light attacks chain into a three-hit combo; the finisher sweeps wide. */
export const COMBO = {
  window: 0.85,
  steps: 3,
  stepBonus: 1.12,
  finisherBonus: 1.75,
  finisherReach: 18,
  finisherKnockback: 160,
};

export type Action = "guard" | "attack" | "heavy" | "royal" | "dodge";
export type Strike = "attack" | "heavy" | "royal";
export type Facing = 1 | -1;
export type PracticeKind = "target" | "crate";

export const PRACTICE_GROUNDS = [
  { x: WORLD.castleX + 199, kind: "target" },
  { x: WORLD.castleX + 244, kind: "crate" },
  { x: WORLD.castleX - 403, kind: "target" },
  { x: WORLD.castleX - 437, kind: "crate" },
  { x: WORLD.castleX - 773, kind: "crate" },
  { x: WORLD.castleX + 618, kind: "crate" },
  { x: WORLD.castleX + 925, kind: "target" },
  { x: WORLD.castleX - 1245, kind: "target" },
  { x: WORLD.castleX + 1502, kind: "crate" },
] as const;
