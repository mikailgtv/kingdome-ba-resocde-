import { clamp } from "../core/math";
import { LIFECYCLE_RATE, RIFT_LAYOUT, riftStateAt, type EnemyKind, type RiftLifecycle, type RiftSize, type RiftSpec } from "./EnemyConfig";

/** The fine-grained eleven-stage rift lifecycle, derived from the coarse day/night
 * lifecycle plus each fissure's continuous open progress so every transition is visible. */
export type RiftStage =
  | "dormant" | "vibration" | "crackPropagation" | "partialOpening" | "lavaExposure"
  | "fireEruption" | "demonEmergence" | "activeInvasion" | "cooling" | "closing" | "recovery";

export const RIFT_STAGE_LABEL: Record<RiftStage, string> = {
  dormant: "Dormant",
  vibration: "Ground Vibration",
  crackPropagation: "Crack Propagation",
  partialOpening: "Partial Opening",
  lavaExposure: "Lava Exposure",
  fireEruption: "Fire Eruption",
  demonEmergence: "Demon Emergence",
  activeInvasion: "Active Invasion",
  cooling: "Cooling",
  closing: "Closing",
  recovery: "Dormant Recovery",
};

/** Derives the visible lifecycle stage from the coarse state and continuous opening. */
export function riftStageOf(state: RiftLifecycle, open: number, spawning: boolean): RiftStage {
  switch (state) {
    case "dormant":
      return open < 0.13 ? "dormant" : "recovery";
    case "awakening":
      return open < 0.25 ? "vibration" : "crackPropagation";
    case "opening":
      return open < 0.45 ? "partialOpening" : open < 0.62 ? "lavaExposure" : "fireEruption";
    case "active":
      return spawning ? "demonEmergence" : open < 0.9 ? "fireEruption" : "activeInvasion";
    case "closing":
      return open > 0.4 ? "cooling" : "closing";
  }
}

export interface RiftView extends RiftSpec {
  variant: number;
  state: RiftLifecycle;
  stage: RiftStage;
  /** 0 = sealed crack, 1 = fully gaping fissure. */
  open: number;
  /** Glow / lava brightness multiplier, drives lighting and particles. */
  intensity: number;
  /** Increases while the ground trembles, drives rock jitter and dust. */
  tremor: number;
  /** 0 = pristine soil, 1 = scorched battlefield around the rift. */
  scorch: number;
}

export interface RiftParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  kind: "ember" | "smoke" | "debris" | "flame" | "ash";
  size: number;
}

export interface RiftSave {
  id: string;
  x: number;
  size: RiftSize;
  side: "west" | "east";
}

export type RiftSound = "rumble" | "crack" | "riftOpen" | "fireErupt" | "riftClose";

const OPEN_TARGET: Record<RiftLifecycle, number> = {
  dormant: 0.1,
  awakening: 0.42,
  opening: 0.82,
  active: 1,
  closing: 0.3,
};

const GLOW_TARGET: Record<RiftLifecycle, number> = {
  dormant: 0.1,
  awakening: 0.45,
  opening: 0.85,
  active: 1,
  closing: 0.28,
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * The infernal rifts: permanent ground fissures that cycle through five animated
 * states in step with the kingdom's day/night clock. Rifts are the only source of demons.
 */
export class RiftSystem {
  readonly states = new Map<string, RiftLifecycle>();
  private open = new Map<string, number>();
  private glow = new Map<string, number>();
  private tremor = new Map<string, number>();
  private scorch = new Map<string, number>();
  private rumbleTimer = 0;
  private crackTimer = 0;
  private lastLifecycle: RiftLifecycle = "dormant";
  private lastStages = new Map<string, RiftStage>();
  /** Set by the EnemyManager while its emergence queue is actively spawning demons. */
  private spawningFlag = false;

  /** Marks whether demons are currently climbing out (drives the "Demon Emergence" stage). */
  setSpawning(active: boolean) {
    this.spawningFlag = active;
  }
  /** Rifts designated as tonight's invasion gates (empty outside an invasion). */
  private gates = new Set<string>();
  private shakePower = 0;
  onSound: (cue: RiftSound) => void = () => {};

  constructor() {
    for (const rift of RIFT_LAYOUT) {
      this.states.set(rift.id, "dormant");
      this.open.set(rift.id, 0.1);
      this.glow.set(rift.id, 0.1);
      this.tremor.set(rift.id, 0);
      this.scorch.set(rift.id, 0);
      this.lastStages.set(rift.id, "dormant");
    }
  }

  /** Warm screen shake consumed by the renderer (brute landings and ground smashes). */
  requestShake(power: number) {
    this.shakePower = Math.min(1, Math.max(this.shakePower, power));
  }

  get shake() {
    return this.shakePower;
  }

  /** Extra darkness applied to the sky around active rifts (0–1). */
  get skyDarken() {
    let m = 0;
    for (const rift of RIFT_LAYOUT) {
      if (this.gates.has(rift.id)) m = Math.max(m, this.glow.get(rift.id) ?? 0);
    }
    return clamp(m * 0.5, 0, 1);
  }

  /** Scorched-ground intensity at world x (sum of nearby active rifts). */
  scorchAt(x: number): number {
    let total = 0;
    for (const rift of RIFT_LAYOUT) {
      const open = this.open.get(rift.id) ?? 0;
      if (open < 0.3) continue;
      const radius = rift.size === "large" ? 74 : rift.size === "medium" ? 56 : 40;
      const d = Math.abs(x - rift.x);
      if (d < radius) total = Math.max(total, open * (1 - d / radius));
    }
    return clamp(total, 0, 1);
  }

  activeGates(): RiftSpec[] {
    return RIFT_LAYOUT.filter((r) => this.gates.has(r.id));
  }

  byId(id: string): RiftSpec | undefined {
    return RIFT_LAYOUT.find((r) => r.id === id);
  }

  /** Spawns a fire burst at a rift and returns the emergence x position for a demon. */
  erupt(rift: RiftSpec, kind: EnemyKind, index: number): number {
    const spread = rift.size === "large" ? 26 : rift.size === "medium" ? 20 : 14;
    const x = rift.x + ((index % 3) - 1) * spread * 0.55;
    const power = kind === "brute" ? 1 : kind === "commander" ? 1.1 : kind === "raider" ? 0.7 : 0.45;
    for (let i = 0; i < 14; i++) this.spawn(rift, "flame", power);
    for (let i = 0; i < 10; i++) this.spawn(rift, "ember", power);
    for (let i = 0; i < 5; i++) this.spawn(rift, "debris", power);
    for (let i = 0; i < 4; i++) this.spawn(rift, "smoke", power);
    if (kind === "commander") for (let i = 0; i < 8; i++) this.spawn(rift, "ash", power);
    if (kind === "brute" || kind === "commander") this.requestShake(0.85);
    else if (kind === "raider") this.requestShake(0.4);
    return x;
  }

  private spawn(rift: RiftSpec, kind: RiftParticle["kind"], power: number) {
    const pool = this.particles[kind];
    if (pool.length >= CAPS[kind]) pool.shift();
    const half = rift.size === "large" ? 34 : rift.size === "medium" ? 27 : 19;
    // Rift lips sit at world y = 0; rising particles carry a negative vy (up).
    const startY = kind === "debris" ? 2 : -2;
    pool.push({
      x: rift.x + rand(-half, half),
      y: startY,
      vx:
        (kind === "debris" ? rand(-34, 34) : kind === "ash" ? rand(-4, 4) : kind === "smoke" ? rand(-7, 7) : rand(-16, 16)) *
        (0.7 + power * 0.5),
      vy:
        kind === "debris"
          ? -rand(120, 230) // bursts up out of the fissure, then gravity pulls it down
          : kind === "smoke"
            ? -rand(10, 22)
            : kind === "ash"
              ? -rand(5, 15)
              : -rand(30, 72) * (0.6 + power),
      age: 0,
      life:
        kind === "debris"
          ? rand(0.6, 1.0)
          : kind === "ash"
            ? rand(2.4, 4)
            : kind === "smoke"
              ? rand(1.4, 2.4)
              : kind === "flame"
                ? rand(0.4, 0.9)
                : rand(0.6, 1.2),
      kind,
      size: kind === "smoke" ? Math.round(rand(2, 4)) : kind === "ash" ? 1 : 1,
    });
  }

  readonly particles: Record<RiftParticle["kind"], RiftParticle[]> = { ember: [], smoke: [], debris: [], flame: [], ash: [] };

  /** Advances lifecycle states, ambient particles, rumbling audio and tremors. */
  update(dt: number, hour: number, raidActive: boolean) {
    const state = riftStateAt(hour);
    if (state !== this.lastLifecycle) {
      if (state === "awakening") this.onSound("rumble");
      if (state === "opening") this.onSound("crack");
      if (state === "active") this.onSound("riftOpen");
      if (state === "closing") this.onSound("riftClose");
      this.lastLifecycle = state;
    }
    if (!raidActive) this.gates.clear();

    for (const rift of RIFT_LAYOUT) {
      const isOpenGate = this.gates.has(rift.id);
      // Rifts that are not tonight's gate stay one step calmer at night.
      const effective: RiftLifecycle = state === "active" && !isOpenGate ? "opening" : state;
      this.states.set(rift.id, effective);
      const targetOpen = OPEN_TARGET[effective];
      const targetGlow = GLOW_TARGET[effective];
      // Lesser fractures snap open and shut fast; the abyss grinds open slowly.
      const rate = (effective === "awakening" || effective === "closing" ? 0.5 : 1.6) * LIFECYCLE_RATE[rift.size];
      this.open.set(rift.id, clamp((this.open.get(rift.id) ?? 0) + (targetOpen - (this.open.get(rift.id) ?? 0)) * rate * dt, 0, 1));
      this.glow.set(rift.id, clamp((this.glow.get(rift.id) ?? 0) + (targetGlow - (this.glow.get(rift.id) ?? 0)) * rate * dt, 0, 1));

      const shaking = effective === "awakening" || effective === "opening";
      const tremorTarget = shaking ? (effective === "opening" ? 1 : 0.55) : effective === "active" ? 0.35 : 0;
      this.tremor.set(rift.id, clamp((this.tremor.get(rift.id) ?? 0) + (tremorTarget - (this.tremor.get(rift.id) ?? 0)) * 2 * dt, 0, 1));

      // Scorched terrain builds while the rift is open, lingers through closing, and
      // only slowly heals after sunrise so the battlefield scars linger into dawn.
      const scorchTarget = effective === "active" ? 1 : effective === "opening" ? 0.55 : 0;
      const scorchRate = effective === "dormant" ? 0.05 : effective === "closing" ? 0.12 : 0.4;
      this.scorch.set(rift.id, clamp((this.scorch.get(rift.id) ?? 0) + (scorchTarget - (this.scorch.get(rift.id) ?? 0)) * scorchRate * dt, 0, 1));

      // Fine-grained stage transitions carry their own procedural cues.
      const stage = riftStageOf(effective, this.open.get(rift.id) ?? 0, this.spawningFlag && isOpenGate);
      if (stage !== this.lastStages.get(rift.id)) {
        if (stage === "crackPropagation") this.onSound("crack");
        if (stage === "lavaExposure") this.onSound("rumble");
        if (stage === "fireEruption" && this.lastStages.get(rift.id) === "lavaExposure") this.onSound("fireErupt");
        this.lastStages.set(rift.id, stage);
      }

      // Ambient fire, embers, smoke, stones and drifting ash
      const intensity = this.glow.get(rift.id) ?? 0;
      if (intensity > 0.2 && Math.random() < dt * (8 + intensity * 26)) this.spawn(rift, "ember", intensity);
      if (intensity > 0.45 && Math.random() < dt * (2 + intensity * 7)) this.spawn(rift, "flame", intensity);
      if (intensity > 0.35 && Math.random() < dt * (1.5 + intensity * 5)) this.spawn(rift, "smoke", intensity);
      if (intensity > 0.5 && Math.random() < dt * (0.6 + intensity * 2)) this.spawn(rift, "ash", intensity * 0.6);
      if (this.tremor.get(rift.id)! > 0.3 && Math.random() < dt * 3.2) this.spawn(rift, "debris", 0.5);
    }

    // Deep underground rumbling while the ground trembles
    if (state === "awakening" || state === "opening") {
      this.rumbleTimer -= dt;
      if (this.rumbleTimer <= 0) {
        this.rumbleTimer = rand(2.4, 4.6);
        this.onSound("rumble");
      }
    }
    if (state === "opening" || state === "active") {
      this.crackTimer -= dt;
      if (this.crackTimer <= 0) {
        this.crackTimer = rand(1.6, 3.4);
        this.onSound(state === "active" ? "fireErupt" : "crack");
      }
    }

    // Particle physics (pooled, capped, cheap)
    for (const kind of Object.keys(this.particles) as RiftParticle["kind"][]) {
      const pool = this.particles[kind];
      for (let i = pool.length - 1; i >= 0; i--) {
        const p = pool[i];
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        // debris arcs: gravity eventually reverses its upward burst into a fall
        if (kind === "debris") p.vy += 330 * dt;
        else if (kind === "ember" || kind === "flame") p.vy += 42 * dt; // decelerate as they rise
        else if (kind === "ash") p.vy += 2 * dt;
        else p.vy += 5 * dt;
        if (p.kind === "ember") p.vx += Math.sin(p.age * 9 + p.x) * 12 * dt;
        if (p.kind === "ash") p.vx += Math.sin(p.age * 1.7 + p.x) * 6 * dt;
        if (p.kind === "debris") p.vx *= 1 - 0.4 * dt;
        if (p.age >= p.life || (p.kind === "debris" && p.y > 60)) pool.splice(i, 1);
      }
    }

    this.shakePower = Math.max(0, this.shakePower - dt * 2.6);
  }

  /** Chooses which fissures open as invasion gates tonight, based on the night plan. */
  designate(riftIds: string[]) {
    this.gates.clear();
    for (const id of riftIds) if (this.states.has(id)) this.gates.add(id);
  }

  /** Emergence point for the Nth demon leaving a rift, spread across the opening. */
  emergenceX(rift: RiftSpec, index: number): number {
    const spread = rift.size === "large" ? 30 : rift.size === "medium" ? 24 : 16;
    return rift.x + (((index % 3) - 1) * spread) / 1.6;
  }

  view(): RiftView[] {
    return RIFT_LAYOUT.map((rift, variant) => ({
      ...rift,
      variant,
      state: this.states.get(rift.id) ?? "dormant",
      stage: riftStageOf(
        this.states.get(rift.id) ?? "dormant",
        this.open.get(rift.id) ?? 0.1,
        this.spawningFlag && this.gates.has(rift.id),
      ),
      open: this.open.get(rift.id) ?? 0.1,
      intensity: this.glow.get(rift.id) ?? 0.1,
      tremor: this.tremor.get(rift.id) ?? 0,
      scorch: this.scorch.get(rift.id) ?? 0,
    }));
  }

  /** Counts rifts currently open (opening/active) for the HUD. */
  get openCount(): number {
    return RIFT_LAYOUT.filter((r) => {
      const s = this.states.get(r.id) ?? "dormant";
      return s === "opening" || s === "active";
    }).length;
  }

  restore(saved?: RiftSave[]) {
    // Rift positions are permanent; the save simply confirms the layout for stability.
    if (Array.isArray(saved) && saved.length) {
      const known = new Set(saved.map((r) => r.id));
      for (const rift of RIFT_LAYOUT) if (!known.has(rift.id)) saved.push({ id: rift.id, x: rift.x, size: rift.size, side: rift.side });
    }
    for (const rift of RIFT_LAYOUT) {
      this.states.set(rift.id, "dormant");
      this.open.set(rift.id, 0.1);
      this.glow.set(rift.id, 0.1);
      this.tremor.set(rift.id, 0);
      this.scorch.set(rift.id, 0);
      this.lastStages.set(rift.id, "dormant");
    }
    this.gates.clear();
    for (const kind of Object.keys(this.particles) as RiftParticle["kind"][]) this.particles[kind].length = 0;
    this.shakePower = 0;
    this.lastLifecycle = "dormant";
  }

  snapshot(): RiftSave[] {
    return RIFT_LAYOUT.map((r) => ({ id: r.id, x: r.x, size: r.size, side: r.side }));
  }
}

const CAPS: Record<RiftParticle["kind"], number> = { ember: 130, smoke: 70, debris: 46, flame: 60, ash: 70 };
