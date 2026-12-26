import { WORLD } from "../config";

/** The five demonic invasion types. Rifts are the exclusive source of enemies. */
export type EnemyKind = "imp" | "raider" | "brute" | "stalker" | "warlock" | "commander" | "overlord";
/** Combat role used by the coordinated invasion AI. */
export type DemonRole = "swarm" | "breacher" | "siege" | "flanker" | "support" | "commander";
export type EnemyState =
  | "emerge" | "roar" | "landing" | "march" | "attack" | "stagger" | "retreat" | "dying";
export type EnemyClip = "march" | "attack" | "die" | "emerge" | "roar";
/** Three permanent rift tiers — labelled Minor / Major / Ancient in the UI. */
export type RiftSize = "small" | "medium" | "large" | "ancient";
export type RiftLifecycle = "dormant" | "awakening" | "opening" | "active" | "closing";

export interface EnemySpec {
  kind: EnemyKind;
  label: string;
  role: DemonRole;
  maxHp: number;
  speed: number;
  damage: number;
  wallDamage: number;
  /** Fraction of normal sword damage resisted (Royal Strike pierces most of it). */
  resistance: number;
  knockbackResist: number;
  reach: number;
  attackPeriod: number;
  bounty: number;
  width: number;
  height: number;
  /** Seconds spent climbing out of a rift before landing. */
  emergeSeconds: number;
  /** Triggers a brief screen shake when this demon lands or smashes the ground. */
  smash?: boolean;
  /** Emits periodic footstep thuds while marching. */
  stomps?: boolean;
  /** Rare elite that coordinates nearby demons. */
  elite?: boolean;
  /** Support demon that pulses buffs to nearby allies (never to itself). */
  support?: boolean;
  /** The Abyssal Overlord: a full boss encounter with phases and a health bar. */
  boss?: boolean;
  /** Tries to slip past the frontline instead of battering walls. */
  bypass?: boolean;
  /** Unleashes a unique roar / war-cry animation on emergence. */
  roars?: boolean;
}

export const ENEMIES: Record<EnemyKind, EnemySpec> = {
  imp: {
    kind: "imp", label: "Ash Imp", role: "swarm",
    maxHp: 34, speed: 62, damage: 6, wallDamage: 7,
    resistance: 0, knockbackResist: 0, reach: 18, attackPeriod: 0.85, bounty: 3,
    width: 30, height: 30, emergeSeconds: 0.85,
  },
  raider: {
    kind: "raider", label: "Hell Raider", role: "breacher",
    maxHp: 84, speed: 40, damage: 13, wallDamage: 18,
    resistance: 0.14, knockbackResist: 0.3, reach: 25, attackPeriod: 1.15, bounty: 6,
    width: 44, height: 54, emergeSeconds: 1.15, stomps: true,
  },
  brute: {
    kind: "brute", label: "Infernal Brute", role: "siege",
    maxHp: 215, speed: 24, damage: 22, wallDamage: 44,
    resistance: 0.3, knockbackResist: 0.72, reach: 32, attackPeriod: 1.7, bounty: 12,
    width: 62, height: 76, emergeSeconds: 1.55, smash: true, stomps: true,
  },
  stalker: {
    kind: "stalker", label: "Cinder Stalker", role: "flanker",
    maxHp: 46, speed: 92, damage: 9, wallDamage: 5,
    resistance: 0.05, knockbackResist: 0.1, reach: 18, attackPeriod: 0.7, bounty: 5,
    width: 34, height: 46, emergeSeconds: 0.8, bypass: true,
  },
  commander: {
    kind: "commander", label: "Infernal Commander", role: "commander",
    maxHp: 320, speed: 30, damage: 26, wallDamage: 36,
    resistance: 0.22, knockbackResist: 0.5, reach: 34, attackPeriod: 1.5, bounty: 25,
    width: 70, height: 88, emergeSeconds: 1.8, smash: true, stomps: true, elite: true, roars: true,
  },
  warlock: {
    kind: "warlock", label: "Abyssal Warlock", role: "support",
    maxHp: 70, speed: 24, damage: 10, wallDamage: 6,
    resistance: 0.1, knockbackResist: 0.15, reach: 30, attackPeriod: 2.2, bounty: 26,
    width: 44, height: 58, emergeSeconds: 1.3, support: true,
  },
  overlord: {
    kind: "overlord", label: "The Abyssal Overlord", role: "commander",
    maxHp: 950, speed: 20, damage: 26, wallDamage: 60,
    resistance: 0.35, knockbackResist: 0.92, reach: 62, attackPeriod: 2.6, bounty: 220,
    width: 118, height: 128, emergeSeconds: 2.6, smash: true, stomps: true, elite: true, roars: true, boss: true,
  },
};

/** Larger rifts hatch hardier demons. Applied as a mild hp / damage multiplier. */
export const RIFT_STRENGTH: Record<RiftSize, number> = {
  small: 0.88,
  medium: 1,
  large: 1.18,
  ancient: 1.35,
};

/** Rift categories: Lesser = narrow fast fractures, Greater = wide branching fissures,
 * Ancient Abyssal = extremely rare massive fractures that only open for advanced invasions. */
export type RiftCategory = "lesser" | "greater" | "ancient";
export const RIFT_CATEGORY: Record<RiftSize, RiftCategory> = {
  small: "lesser",
  medium: "greater",
  large: "greater",
  ancient: "ancient",
};

/** How fast each rift size moves through its lifecycle (open/glow/scorch interpolation). */
export const LIFECYCLE_RATE: Record<RiftSize, number> = {
  small: 1.6,
  medium: 1.0,
  large: 0.85,
  ancient: 0.55,
};

/** Human-readable tier names for the invasion interface. */
export const RIFT_TIER: Record<RiftSize, string> = {
  small: "Lesser Rift",
  medium: "Greater Rift",
  large: "Greater Rift",
  ancient: "Ancient Abyssal Rift",
};

/** Permanent infernal fissures. Hand-placed clear of every building, wall, treasure cache,
 * practice target and the castle's central safe zone, and spread across both flanks. */
export interface RiftSpec {
  id: string;
  x: number;
  side: "west" | "east";
  size: RiftSize;
}

export const RIFT_LAYOUT: readonly RiftSpec[] = [
  { id: "rift_w1", x: 300, side: "west", size: "large" },
  { id: "rift_w2", x: 425, side: "west", size: "small" },
  { id: "rift_w3", x: 565, side: "west", size: "medium" },
  { id: "rift_e1", x: WORLD.castleX + 1150, side: "east", size: "medium" },
  { id: "rift_e2", x: WORLD.castleX + 1320, side: "east", size: "large" },
  { id: "rift_e3", x: WORLD.castleX + 1450, side: "east", size: "small" },
  // The Ancient Abyssal Rift sleeps at the world's edge and never opens for ordinary nights.
  { id: "rift_abyss", x: 170, side: "west", size: "ancient" },
];

/** Lifecycle thresholds in in-game hours, synchronised with the existing 15-minute clock. */
export const RIFT_HOURS = {
  dormantEnd: 17.0,
  awakeningEnd: 18.2,
  openingEnd: 19.5,
  closingEnd: 6.4,
  /** Surviving demons retreat back to their rifts at sunrise. */
  retreatHour: 4.9,
};

export function riftStateAt(hour: number): RiftLifecycle {
  if (hour >= RIFT_HOURS.openingEnd || hour < RIFT_HOURS.retreatHour) return "active";
  if (hour >= RIFT_HOURS.retreatHour && hour < RIFT_HOURS.closingEnd) return "closing";
  if (hour >= RIFT_HOURS.closingEnd && hour < RIFT_HOURS.dormantEnd) return "dormant";
  if (hour >= RIFT_HOURS.dormantEnd && hour < RIFT_HOURS.awakeningEnd) return "awakening";
  return "opening";
}

/** Three-stage nightly invasion: Awakening → Assault → Siege. */
export type InvasionStage = "awakening" | "assault" | "siege";

/** Dynamic siege doctrines picked by the siege director each night. */
export type SiegeType =
  | "scout" | "swarm" | "westSiege" | "eastSiege" | "twoFront" | "heavy" | "commander" | "abyssal";

export const SIEGE_LABEL: Record<SiegeType, string> = {
  scout: "Scout Raid",
  swarm: "Swarm Assault",
  westSiege: "Western Siege",
  eastSiege: "Eastern Siege",
  twoFront: "Two-Front Assault",
  heavy: "Heavy Siege",
  commander: "Commander Invasion",
  abyssal: "Abyssal Awakening",
};

/** Difficulty settings: pressure dials that keep every mode playable. */
export type Difficulty = "story" | "kingdom" | "infernal";
export const DIFFICULTY = {
  story: { label: "Story", budget: 0.8, damage: 0.85, recovery: 1.5 },
  kingdom: { label: "Kingdom", budget: 1.0, damage: 1.0, recovery: 1.0 },
  infernal: { label: "Infernal", budget: 1.2, damage: 1.15, recovery: 0.75 },
} as const;

export interface NightPlan {
  /** Rifts designated as invasion gates tonight. */
  riftIds: string[];
  /** Full finite enemy budget for the night, consumed across the three stages. */
  composition: EnemyKind[];
  /** The siege doctrine the director will execute tonight. */
  siegeType: SiegeType;
}

/** Weighted, deterministic siege selection: every night feels different, never unfair. */
export function pickSiegeType(day: number, castleLevel: number): SiegeType {
  if (day <= 2) return "scout";
  const v = (day * 37 + castleLevel * 11) % 100;
  if (day >= 10 && v >= 97) return "abyssal";      // rare Ancient Abyssal awakening
  if (day >= 7 && v >= 88) return "commander";      // elite coordinated assault
  if (day >= 6 && v >= 70) return "twoFront";       // both flanks at once
  if (day >= 5 && v >= 58) return "heavy";          // brutes focus structures
  if (v >= 38) return "swarm";                      // mass of small demons
  if (v >= 19) return "westSiege";
  return "eastSiege";
}

const IMP_GROUP = (n: number): EnemyKind[] => Array.from({ length: n }, () => "imp" as EnemyKind);

/** Invasion progression: gentle first nights, then more rifts and heavier demons.
 * Scales with survived nights, castle level, kingdom population and defensive strength
 * (population & defence fold into `castleLevel` here as a single difficulty proxy so the
 * deterministic night-plan stays pure and testable). */
export function buildNightPlan(day: number, castleLevel: number, difficulty: Difficulty = "kingdom"): NightPlan {
  const power = Math.max(1, Math.round(day + (castleLevel - 1) * 1.3));
  let riftCount = 1;
  let core: EnemyKind[] = IMP_GROUP(3);

  if (day <= 2) {
    riftCount = 1;
    core = IMP_GROUP(day === 1 ? 3 : 4);
  } else if (day <= 4) {
    riftCount = 2;
    core = ["imp", "imp", "raider", "imp", "raider", "imp"];
  } else if (day <= 6) {
    riftCount = 3;
    core = ["imp", "imp", "raider", "raider", "imp", "raider", "brute", "imp", "raider", "imp"];
  } else {
    riftCount = 4;
    const brutes = Math.min(4, 2 + Math.floor((power - 7) / 3));
    const raiders = Math.min(8, 4 + Math.floor((power - 7) / 2));
    const imps = Math.min(6, 3 + Math.floor((power - 7) / 2));
    core = [
      ...IMP_GROUP(imps),
      ...Array.from({ length: raiders }, () => "raider" as EnemyKind),
      ...Array.from({ length: brutes }, () => "brute" as EnemyKind),
    ];
  }

  // Cinder Stalkers flank from night 4; Abyssal Warlocks empower from night 5;
  // the Infernal Commander arrives from night 7. The Overlord never joins the budget:
  // he is the Abyssal Awakening's centrepiece, spawned separately from his ancient rift.
  const composition = [...core];
  if (day >= 4) composition.push("stalker", "stalker");
  if (day >= 5) composition.push("warlock");
  if (day >= 7) composition.push("commander");

  // Deterministic rotation so different fissures open on different nights.
  // The Ancient Abyssal Rift is excluded: it only opens for advanced invasions.
  const order = RIFT_LAYOUT.filter(r => r.size !== "ancient").sort(
    (a, b) => ((a.x * 7 + day * 31) % 13) - ((b.x * 7 + day * 31) % 13),
  );
  // Difficulty trims or extends the finite budget (never past the hard cap of 18).
  const cap = Math.max(3, Math.round(18 * DIFFICULTY[difficulty].budget));
  const siegeType = pickSiegeType(day, castleLevel);
  const gates = order.slice(0, riftCount).map((r) => r.id);
  // Two-front assaults force gates on both flanks of the kingdom.
  const finalGates = siegeType === "twoFront"
    ? [
        ...gates.filter(id => id.startsWith("rift_w")).slice(0, 2),
        ...gates.filter(id => id.startsWith("rift_e")).slice(0, 2),
      ].slice(0, riftCount)
    : gates;
  return {
    riftIds: finalGates,
    composition: composition.slice(0, cap),
    siegeType,
  };
}

/** Splits a night's finite budget into three escalating waves. */
export function stageComposition(plan: NightPlan): Record<InvasionStage, EnemyKind[]> {
  const n = plan.composition.length;
  const a = Math.max(1, Math.round(n * 0.34));
  const b = Math.max(1, Math.round(n * 0.66));
  return {
    awakening: plan.composition.slice(0, a),
    assault: plan.composition.slice(a, b),
    siege: plan.composition.slice(b),
  };
}
