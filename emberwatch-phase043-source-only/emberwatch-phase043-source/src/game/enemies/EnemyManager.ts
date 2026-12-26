import { WORLD } from "../config";
import { clamp } from "../core/math";
import type { BuildingInstance, BuildingManager } from "../buildings/BuildingManager";
import type { Villager, VillagerManager } from "../villagers/VillagerManager";
import { RiftSystem, type RiftSave } from "./RiftSystem";
import {
  buildNightPlan, DIFFICULTY, ENEMIES, RIFT_HOURS, riftStateAt, stageComposition,
  type DemonRole, type Difficulty, type EnemyKind, type EnemyState, type InvasionStage,
  type NightPlan, type SiegeType,
} from "./EnemyConfig";

export interface Enemy {
  id: number;
  kind: EnemyKind;
  role: DemonRole;
  x: number;
  vx: number;
  facing: 1 | -1;
  side: "west" | "east";
  riftId: string;
  hp: number;
  maxHp: number;
  state: EnemyState;
  dead: boolean;
  deathAge: number;
  hitFlash: number;
  attackTimer: number;
  staggerTimer: number;
  animTime: number;
  /** Seconds spent climbing out of the fissure. */
  emergeAge: number;
  /** Seconds spent crouched on the rim, looking toward the kingdom. */
  landingAge: number;
  /** Seconds left in a commander's roar (cinematic entrance). */
  roarAge: number;
  /** Seconds of vendetta against the knight after being struck. */
  aggroTimer: number;
  /** Cinder Stalkers slink back to their rift once badly wounded. */
  fled: boolean;
  stepTimer: number;
  growlTimer: number;
  /** Countdown of the readable attack telegraph before a strike lands. */
  windup: number;
  /** Remaining seconds of a warlock's battle-buff (faster, stronger). */
  buff: number;
  /** Remaining seconds of an exposed vulnerability window (full damage taken). */
  vulnerable: number;
  /** Tactical squad this demon marches with. */
  squad: SquadKind;
  /** Boss combat phase (0 = none, 1..3). */
  bossPhase: number;
  /** Cooldown for the boss's ground shockwave. */
  shockTimer: number;
  /** Queued special attack executed when the telegraph expires. */
  castPending: "" | "melee" | "shock" | "inferno" | "pulse";
  /** Boss-only: seconds until the next Burning Core fire eruption. */
  infernoTimer?: number;
}

export type SquadKind = "swarm" | "assault" | "siege" | "command" | "support";

export interface DamagePopup {
  x: number;
  y: number;
  text: string;
  colour: string;
  age: number;
}

export interface ImpactSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  colour: string;
  age: number;
  life: number;
}

export interface SmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
}

export type EnemySound =
  | "enemyAttack" | "enemyDie" | "hit" | "raidWarn" | "knightHit" | "guardHit"
  | "demonEmerge" | "demonStep" | "growl" | "smash" | "commanderRoar" | "wallBreach" | "moraleBreak"
  | "warlockPulse" | "bossRoar" | "castleHit" | "bossPhase" | "fireErupt";

export type InvasionPhase = "calm" | "trembling" | "opening" | "emerging" | "defend" | "victory";

export interface DirectionWarning {
  side: "west" | "east";
  label: string;
}

export interface RaidStatus {
  phase: InvasionPhase;
  night: number;
  stage: InvasionStage | null;
  siegeType: SiegeType | null;
  riftsOpen: number;
  activeRifts: number;
  remaining: number;
  total: number;
  defeated: number;
  warnings: DirectionWarning[];
  /** Live boss encounter read-out for the HUD bar. */
  boss: { name: string; hp: number; maxHp: number; phase: number } | null;
}

export interface WorldProgressSave {
  day: number;
  hour?: number;
  raidsSurvived: number;
  lastRaidDay: number;
  rewardedDay?: number;
  rifts?: RiftSave[];
  invasion?: { riftIds: string[]; spawned: number; defeated: number; total: number; stage?: InvasionStage; siegeType?: SiegeType };
  demons?: { k: EnemyKind; x: number; hp: number; f: 1 | -1; s: "west" | "east" }[];
  /** How many Infernal Commanders the kingdom has faced. */
  commanders?: number;
  /** Mid-boss-fight checkpoint so the encounter resumes after a reload. */
  boss?: { hp: number } | undefined;
}

function spec_isBoss(e: Enemy): boolean { return e.bossPhase > 0; }

const DUST = ["#c8b89c", "#8a6a52", "#5a4238"];
const STAGE_GAP: Record<Exclude<InvasionStage, "awakening">, number> = { assault: 5.2, siege: 6.4 };
const rand = (a: number, b: number) => a + Math.random() * (b - a);

const STAGE_ANNOUNCE: Record<InvasionStage, string> = {
  awakening: "AWAKENING",
  assault: "ASSAULT",
  siege: "SIEGE",
};

/**
 * Nightly demonic invasions, now fought in three escalating stages. Demons climb out
 * of the infernal rifts in role-based packs — swarms of imps, wall-breaching raiders,
 * siege brutes, flank stalkers that slip past the walls, all under the command of a
 * rare Infernal Commander whose aura drives them forward.
 */
export class EnemyManager {
  readonly list: Enemy[] = [];
  readonly popups: DamagePopup[] = [];
  readonly sparks: ImpactSpark[] = [];
  readonly smoke: SmokePuff[] = [];
  readonly rifts = new RiftSystem();
  day = 1;
  raidsSurvived = 0;
  lastRaidDay = 0;
  /** Total Infernal Commanders encountered across all nights. */
  commanders = 0;
  private rewardedDay = 0;
  private nextId = 1;
  private spawnQueue: { kind: EnemyKind; riftId: string; delay: number; index: number }[] = [];
  private spawned = 0;
  private defeated = 0;
  private waveTotal = 0;
  private plan: NightPlan | null = null;
  private stage: InvasionStage | null = null;
  private stageTimer = 0;
  private phase: InvasionPhase = "calm";
  private warnedDay = 0;
  private prevHour = 8.6;
  private difficulty: Difficulty = "kingdom";
  private directorTimer = 0;
  private siegeType: SiegeType | null = null;
  private bossId: number | null = null;
  private bossDefeatedTonight = false;
  private pendingBoss = false;
  private restoredBossHp: number | null = null;
  private squadFallback = false;

  onSound: (cue: EnemySound) => void = () => {};
  onBounty: (x: number, coins: number) => void = () => {};
  onDawn: (day: number, survivedRaid: boolean) => void = () => {};
  onKnightHit: (enemy: Enemy, damage: number) => void = () => {};
  onStage: (stage: InvasionStage) => void = () => {};
  /** Castle integrity damage: fired only after defences fall and demons reach the keep. */
  onCastleHit: (amount: number) => void = () => {};
  /** Fired once when the Abyssal Overlord falls. */
  onBossDefeated: () => void = () => {};
  /** Morale event feed for the kingdom morale system. */
  onMorale: (event: "breach" | "commanderSlain" | "bossSlain" | "bossArrives" | "invasionWon") => void = () => {};

  setDifficulty(difficulty: Difficulty) {
    this.difficulty = difficulty;
  }

  get active(): boolean {
    return this.phase === "emerging" || this.phase === "defend";
  }

  get invasionStage(): InvasionStage | null {
    return this.active ? this.stage : null;
  }

  get status(): RaidStatus {
    const alive = this.list.filter(e => !e.dead).length + this.spawnQueue.length;
    const gates = this.rifts.activeGates();
    const warnings: DirectionWarning[] = [];
    if (this.phase === "trembling" || this.phase === "opening" || this.phase === "emerging") {
      for (const g of gates) warnings.push({ side: g.side, label: STAGE_ANNOUNCE[this.stage ?? "awakening"] });
    }
    const boss = this.bossId !== null ? this.list.find(e => e.id === this.bossId && !e.dead) : undefined;
    return {
      phase: this.phase,
      night: this.day,
      stage: this.active ? this.stage : null,
      siegeType: this.active ? this.siegeType : null,
      riftsOpen: this.rifts.openCount,
      activeRifts: gates.length,
      remaining: alive,
      total: this.waveTotal,
      defeated: this.defeated,
      warnings,
      boss: boss
        ? { name: ENEMIES.overlord.label, hp: Math.round(boss.hp), maxHp: boss.maxHp, phase: boss.bossPhase }
        : null,
    };
  }

  enemyAt(worldX: number, aboveGround: number): Enemy | null {
    for (const e of this.list) {
      if (e.dead || e.state === "emerge" || e.state === "retreat") continue;
      const spec = ENEMIES[e.kind];
      if (Math.abs(worldX - e.x) <= spec.width * 0.55 && aboveGround >= -4 && aboveGround <= spec.height + 6) return e;
    }
    return null;
  }

  damageEnemy(e: Enemy, rawDamage: number, direction: 1 | -1, pierce = false, knockback = 120): boolean {
    if (e.dead || e.state === "emerge") return false;
    const spec = ENEMIES[e.kind];
    const exposed = e.vulnerable > 0;
    const resist = exposed ? 0 : pierce ? spec.resistance * 0.45 : spec.resistance;
    const dealt = Math.max(1, Math.round(rawDamage * (1 - resist)));
    e.hp = Math.max(0, e.hp - dealt);
    e.hitFlash = 0.16;
    // Struck demons hold a short vendetta against the knight.
    e.aggroTimer = Math.max(e.aggroTimer, 4.5);
    const kb = knockback * (1 - spec.knockbackResist);
    e.vx = direction * kb;
    if (kb > 45 && e.state !== "dying" && e.state !== "retreat") {
      // Bosses shrug off stagger unless their core is exposed.
      const maxStagger = spec.boss ? (exposed ? 0.35 : 0.04) : e.kind === "brute" || e.kind === "commander" ? 0.1 : 0.22;
      e.staggerTimer = Math.max(e.staggerTimer, maxStagger);
      e.state = "stagger";
    }
    this.addPopup(e.x, spec.height + 4, `-${dealt}`, pierce ? "#ffe14a" : "#ffb04a");
    this.burstSparks(e.x, spec.height * 0.55, direction, pierce ? "#ffd85a" : "#ff7a2a", pierce ? 10 : 6);
    // Wounded stalkers slink back into their rift instead of fighting to the death.
    if (!e.dead && e.kind === "stalker" && !e.fled && e.hp > 0 && e.hp <= spec.maxHp * 0.28) {
      e.fled = true;
      e.state = "retreat";
      this.addPopup(e.x, spec.height + 12, "!", "#ff9df2");
      return false;
    }
    if (e.hp <= 0) {
      e.dead = true;
      e.state = "dying";
      e.deathAge = 0;
      this.defeated++;
      this.onSound("enemyDie");
      this.onBounty(e.x, spec.bounty);
      this.addPopup(e.x, spec.height + 14, `+${spec.bounty}`, "#ffdf66");
      // Demons burst into embers, smoke and dark ash
      this.burstSparks(e.x, spec.height * 0.5, direction, "#ff6c1c", 9);
      this.burstSparks(e.x, spec.height * 0.5, direction, "#ffd85a", 5);
      for (let i = 0; i < 6; i++) this.puff(e.x + rand(-8, 8), rand(6, spec.height * 0.7), rand(4, 12), rand(1.5, 2.6), 3);
      if (e.kind === "commander") this.commanderFall(e);
      if (spec.boss && this.bossId === e.id) {
        this.bossId = null;
        if (!this.bossDefeatedTonight) {
          this.bossDefeatedTonight = true;
          this.onSound("bossPhase");
          this.onMorale("bossSlain");
          this.onBossDefeated();
        }
        for (let i = 0; i < 30; i++) this.burstSparks(e.x + rand(-50, 50), rand(10, 110), Math.random() < 0.5 ? -1 : 1, "#ff6c1c", 1);
        for (let i = 0; i < 16; i++) this.puff(e.x + rand(-46, 46), rand(10, 110), rand(-18, 18), rand(1.6, 3), 5);
        this.rifts.requestShake(1);
        this.addPopup(e.x, spec.height + 20, "THE OVERLORD FALLS", "#ffdf66");
      }
      return true;
    }
    this.onSound("hit");
    return false;
  }

  /** The command chain shatters: nearby demons reel as their elite burns away. */
  private commanderFall(commander: Enemy) {
    this.onSound("moraleBreak");
    this.onMorale?.("commanderSlain");
    for (const e of this.list) {
      if (e.dead || e === commander) continue;
      if (Math.abs(e.x - commander.x) > 170) continue;
      if (e.state !== "emerge" && e.state !== "retreat") {
        e.staggerTimer = Math.max(e.staggerTimer, 0.5);
        e.state = "stagger";
      }
    }
    for (let i = 0; i < 22; i++) this.burstSparks(commander.x + rand(-30, 30), rand(20, 80), Math.random() < 0.5 ? -1 : 1, "#ff6c1c", 1);
    for (let i = 0; i < 10; i++) this.puff(commander.x + rand(-26, 26), rand(10, 70), rand(-16, 16), rand(1.4, 2.6), 4);
    this.rifts.requestShake(0.9);
    this.addPopup(commander.x, ENEMIES.commander.height + 18, "FALLEN", "#ffdf66");
  }

  addPopup(x: number, y: number, text: string, colour: string) {
    if (this.popups.length > 28) this.popups.shift();
    this.popups.push({ x, y, text, colour, age: 0 });
  }

  burstSparks(x: number, y: number, dir: number, colour: string, count: number) {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length > 110) this.sparks.shift();
      const spread = (Math.random() - 0.5) * 85;
      this.sparks.push({
        x, y,
        vx: dir * (28 + Math.random() * 55) + spread * 0.4,
        vy: -30 - Math.random() * 55,
        colour: i % 3 === 0 ? "#fff2a6" : colour,
        age: 0,
        life: 0.28 + Math.random() * 0.24,
      });
    }
  }

  puff(x: number, y: number, vx: number, life: number, size = 2) {
    if (this.smoke.length > 70) this.smoke.shift();
    this.smoke.push({ x, y, vx, vy: -rand(6, 18), age: 0, life, size });
  }

  /** Opens tonight's invasion gates and schedules the first (Awakening) stage. */
  startInvasion(castleLevel: number) {
    this.lastRaidDay = this.day;
    this.phase = "emerging";
    this.spawnQueue.length = 0;
    this.spawned = 0;
    this.defeated = 0;
    this.stageTimer = 0;
    this.pendingBoss = false;
    this.bossDefeatedTonight = false;
    this.restoredBossHp = null;
    this.squadFallback = false;

    const plan = buildNightPlan(this.day, castleLevel, this.difficulty);
    this.plan = plan;
    this.siegeType = plan.siegeType;
    this.rifts.designate(plan.riftIds);
    this.waveTotal = plan.composition.length;
    this.buildSquads(plan.composition);
    // The Abyssal Awakening: the ancient rift opens and the Overlord leads the siege stage.
    if (plan.siegeType === "abyssal") {
      const abyss = this.rifts.byId("rift_abyss");
      if (abyss) {
        this.rifts.designate([...plan.riftIds, abyss.id]);
        this.waveTotal += 1;
        this.bossDefeatedTonight = false;
        this.pendingBoss = true;
      }
    }
    this.enterStage("awakening");
    this.onSound("raidWarn");
  }

  /** Partitions tonight's finite budget into tactical squads for the army director. */
  private buildSquads(composition: EnemyKind[]) {
    let swarmPack: EnemyKind[] = [];
    let assaultPack: EnemyKind[] = [];
    const squadOf = new Map<number, SquadKind>();
    let queueIndex = 0;
    for (const kind of composition) {
      let role: SquadKind;
      if (kind === "imp" || kind === "stalker") {
        role = "swarm";
        swarmPack.push(kind);
        if (swarmPack.length >= 4) { swarmPack = []; }
      } else if (kind === "brute") {
        role = "siege";
      } else if (kind === "commander" || kind === "overlord") {
        role = "command";
      } else if (kind === "warlock") {
        role = "support";
      } else {
        role = "assault";
        assaultPack.push(kind);
        if (assaultPack.length >= 3) assaultPack = [];
      }
      squadOf.set(queueIndex, role);
      queueIndex++;
    }
    this.queueSquadOf = squadOf;
  }

  private queueSquadOf: Map<number, SquadKind> = new Map();

  /** Queues one stage of tonight's finite budget, announced by the HUD. */
  private enterStage(stage: InvasionStage) {
    this.stage = stage;
    this.stageTimer = 0;
    this.onStage(stage);
    const slices = stageComposition(this.plan!);
    const gates = this.rifts.activeGates();
    const base = stage === "awakening" ? 0.8 : stage === "assault" ? 1.3 : 1.6;
    const gap = stage === "awakening" ? 2.0 : stage === "assault" ? 1.7 : 2.3;
    slices[stage].forEach((kind, i) => {
      const rift = gates[i % Math.max(1, gates.length)];
      this.spawnQueue.push({ kind, riftId: rift.id, delay: base + i * gap, index: this.spawned + i });
    });
  }

  private spawnDemon(kind: EnemyKind, riftId: string, index: number) {
    const rift = this.rifts.byId(riftId);
    if (!rift) return;
    const spec = ENEMIES[kind];
    const x = this.rifts.erupt(rift, kind, index);
    this.onSound(kind === "overlord" ? "bossRoar" : "demonEmerge");
    if (kind === "commander") {
      this.commanders++;
      this.addPopup(x, spec.height + 26, "THE COMMANDER", "#ffdf66");
    }
    const squad = this.queueSquadOf.get(index) ?? (spec.support ? "support" : "assault");
    const e: Enemy = {
      id: this.nextId++, kind, role: spec.role, x, vx: 0,
      facing: rift.side === "west" ? 1 : -1, side: rift.side, riftId,
      hp: spec.maxHp, maxHp: spec.maxHp,
      state: "emerge", dead: false, deathAge: 0, hitFlash: 0,
      attackTimer: 0.5, staggerTimer: 0, animTime: rand(0, 4),
      emergeAge: 0, landingAge: 0, roarAge: 0, aggroTimer: 0, fled: false,
      stepTimer: 0, growlTimer: rand(2, 7),
      windup: 0, buff: 0, vulnerable: 0, squad, bossPhase: spec.boss ? 1 : 0,
      shockTimer: 6, castPending: "",
    };
    if (spec.boss) {
      this.bossId = e.id;
      e.state = "emerge";
      this.addPopup(x, spec.height + 40, "THE ABYSSAL OVERLORD", "#ff5a3a");
      this.rifts.requestShake(1);
    }
    this.list.push(e);
    this.spawned++;
  }

  /** Strength aura of a living Infernal Commander plus a warlock's battle-buff. */
  private auraBoost(e: Enemy): number {
    let aura = 1;
    if (e.buff > 0) aura += 0.25;
    if (e.kind === "commander" || spec_isBoss(e)) return aura;
    for (const c of this.list) {
      if (c.dead || c.kind !== "commander") continue;
      if (Math.abs(c.x - e.x) <= 120) { aura += 0.2; break; }
    }
    return aura;
  }

  private hasCommander(): boolean {
    return this.list.some(e => !e.dead && e.kind === "commander");
  }

  /** Softly pushes overlapping demons apart so packs keep readable spacing. */
  private separate(dt: number) {
    const act = this.list.filter(e => !e.dead && e.state !== "emerge" && e.state !== "dying");
    for (let i = 0; i < act.length; i++) {
      for (let j = i + 1; j < act.length; j++) {
        const a = act[i];
        const b = act[j];
        const min = (ENEMIES[a.kind].width + ENEMIES[b.kind].width) * 0.31 + 5;
        const d = b.x - a.x;
        const ad = Math.abs(d);
        if (ad >= min || ad < 0.01) continue;
        const overlap = ((min - ad) / min) * 26 * dt;
        const s = Math.sign(d) || (a.id < b.id ? 1 : -1);
        a.x = clamp(a.x - s * overlap, 24, WORLD.width - 24);
        b.x = clamp(b.x + s * overlap, 24, WORLD.width - 24);
      }
    }
  }

  /** Updates the invasion clock, stage machine, demon AI and combat particles. */
  update(
    dt: number,
    hour: number,
    castleLevel: number,
    knightX: number,
    knightDead: boolean,
    buildings: BuildingManager,
    villagers: VillagerManager,
  ) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].age += dt;
      this.popups[i].y += dt * 18;
      if (this.popups[i].age >= 0.85) this.popups.splice(i, 1);
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 170 * dt;
      if (s.age >= s.life) this.sparks.splice(i, 1);
    }
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const s = this.smoke[i];
      s.age += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.age >= s.life) this.smoke.splice(i, 1);
    }

    const lifecycle = riftStateAt(hour);
    const crossedDawn = this.prevHour < RIFT_HOURS.retreatHour && hour >= RIFT_HOURS.retreatHour;
    const isNight = lifecycle === "active";
    this.prevHour = hour;

    if (crossedDawn) {
      const hadRaid = this.lastRaidDay === this.day;
      if (this.phase === "emerging" || this.phase === "defend") {
        for (const e of this.list) if (!e.dead) e.state = "retreat";
        this.spawnQueue.length = 0;
        this.phase = "calm";
        this.stage = null;
      } else if (this.phase === "victory") this.phase = "calm";
      this.day++;
      if (this.rewardedDay !== this.day) {
        this.rewardedDay = this.day;
        this.onDawn(this.day, hadRaid);
      }
    }

    // HUD phases driven by the rift lifecycle
    if (this.phase === "calm" || this.phase === "victory") {
      if (lifecycle === "awakening" && this.warnedDay !== this.day) {
        this.warnedDay = this.day;
        this.phase = "trembling";
      } else if (lifecycle === "opening") this.phase = "opening";
    }
    if (isNight && this.lastRaidDay < this.day) this.startInvasion(castleLevel);
    else if (this.phase === "emerging" && this.spawnQueue.length === 0) this.phase = "defend";

    this.rifts.setSpawning(this.spawnQueue.length > 0 && this.active);
    this.rifts.update(dt, hour, this.active);

    // Emergence queue: demons climb out of their rift one by one
    for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
      const q = this.spawnQueue[i];
      q.delay -= dt;
      if (q.delay <= 0) {
        this.spawnQueue.splice(i, 1);
        this.spawnDemon(q.kind, q.riftId, q.index);
      }
    }

    // A reloaded abyssal night whose stage is already Siege resumes its Overlord at once.
    if (this.pendingBoss && this.stage === "siege" && this.phase === "defend") {
      this.pendingBoss = false;
      const abyss = this.rifts.byId("rift_abyss");
      if (abyss) {
        this.spawnDemon("overlord", abyss.id, this.spawned);
        if (this.restoredBossHp !== null) {
          const boss = this.list.find(x => x.id === this.bossId);
          if (boss) boss.hp = clamp(this.restoredBossHp, 1, boss.maxHp);
          this.restoredBossHp = null;
        }
      }
    }

    // Stage machine: Awakening → Assault → Siege, announced as each wave surfaces
    if (this.phase === "emerging" || this.phase === "defend") {
      if (this.spawnQueue.length === 0 && this.stage && this.stage !== "siege") {
        this.stageTimer += dt;
        if (this.stageTimer >= STAGE_GAP[this.stage === "awakening" ? "assault" : "siege"]) {
          const next: InvasionStage = this.stage === "awakening" ? "assault" : "siege";
          this.enterStage(next);
          this.phase = "emerging";
          this.onSound("raidWarn");
          this.addPopup(WORLD.castleX, 96, STAGE_ANNOUNCE[next], "#ff9884");
          // The Abyssal Awakening culminates here: the Overlord climbs from his ancient rift.
          if (this.pendingBoss && next === "siege") {
            this.pendingBoss = false;
            const abyss = this.rifts.byId("rift_abyss");
            if (abyss) {
              this.spawnDemon("overlord", abyss.id, this.spawned);
              if (this.restoredBossHp !== null) {
                const boss = this.list.find(x => x.id === this.bossId);
                if (boss) boss.hp = clamp(this.restoredBossHp, 1, boss.maxHp);
                this.restoredBossHp = null;
              }
            }
          }
        }
      }
    }

    // Army director: reassesses squad courage and objectives every few seconds.
    this.directorTimer -= dt;
    if (this.directorTimer <= 0 && this.active) {
      this.directorTimer = 2.5;
      this.directorTick();
    }

    this.separate(dt);

    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      // Sanitize fields that external code (tests, older saves) may omit.
      if (!Number.isFinite(e.aggroTimer)) e.aggroTimer = 0;
      if (!Number.isFinite(e.roarAge)) e.roarAge = 0;
      e.role = e.role ?? ENEMIES[e.kind].role;
      if (e.dead) {
        e.deathAge += dt;
        if (e.deathAge >= 0.75) this.list.splice(i, 1);
        continue;
      }
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.aggroTimer = Math.max(0, e.aggroTimer - dt);
      e.animTime += dt;
      e.buff = Math.max(0, e.buff - dt);
      e.vulnerable = Math.max(0, e.vulnerable - dt);
      e.windup = Math.max(0, e.windup - dt);
      if (e.attackTimer > 0) e.attackTimer -= dt;
      if (e.vx !== 0) {
        e.x = clamp(e.x + e.vx * dt, 24, WORLD.width - 24);
        e.vx *= Math.exp(-8 * dt);
        if (Math.abs(e.vx) < 2) e.vx = 0;
      }

      const spec = ENEMIES[e.kind];
      if (e.state === "emerge") {
        e.emergeAge += dt;
        if (e.emergeAge >= spec.emergeSeconds) {
          e.state = "landing";
          e.landingAge = 0;
          this.rifts.requestShake(spec.smash ? 0.9 : 0.35);
          // Landing dust and debris kicked up around the fissure rim
          for (let k = 0; k < (spec.smash ? 12 : 6); k++) {
            this.burstSparks(e.x + rand(-14, 14), 4, Math.random() < 0.5 ? -1 : 1, DUST[k % DUST.length], 1);
          }
          for (let k = 0; k < 4; k++) this.puff(e.x + rand(-12, 12), rand(2, 8), rand(-10, 10), rand(1, 2), spec.smash ? 4 : 2);
          // The Infernal Commander announces itself with a ground-shaking roar
          if (spec.roars) {
            e.state = "roar";
            e.roarAge = 0;
            this.onSound(spec.boss ? "bossRoar" : "commanderRoar");
            this.rifts.requestShake(1);
            if (spec.boss) this.onMorale("bossArrives");
          }
        }
        continue;
      }
      if (e.state === "roar") {
        e.roarAge += dt;
        e.facing = WORLD.castleX >= e.x ? 1 : -1;
        if (e.roarAge >= 1.2) {
          e.state = "landing";
          e.landingAge = 0;
        }
        continue;
      }
      if (e.state === "landing") {
        e.landingAge += dt;
        // Glare toward the kingdom before charging
        e.facing = WORLD.castleX >= e.x ? 1 : -1;
        if (e.landingAge >= 0.5) e.state = "march";
        continue;
      }
      if (e.staggerTimer > 0) {
        e.staggerTimer = Math.max(0, e.staggerTimer - dt);
        if (e.staggerTimer === 0) e.state = "march";
        continue;
      }
      if (e.state === "retreat") {
        const rift = this.rifts.byId(e.riftId);
        const goal = rift ? rift.x : e.side === "west" ? 30 : WORLD.width - 30;
        e.facing = goal >= e.x ? 1 : -1;
        e.x = clamp(e.x + e.facing * spec.speed * 1.3 * dt, 24, WORLD.width - 24);
        if (Math.abs(e.x - goal) < 16) {
          this.list.splice(i, 1);
          if (e.kind === "stalker") this.addPopup(e.x, 30, "fled", "#c8b8d8");
        }
        continue;
      }

      // Demon footsteps and growls (commanders roar instead of growling)
      if (spec.stomps && e.state === "march") {
        e.stepTimer -= dt;
        if (e.stepTimer <= 0) {
          e.stepTimer = spec.smash ? 0.85 : 0.55;
          this.onSound("demonStep");
        }
      }
      e.growlTimer -= dt;
      if (e.growlTimer <= 0) {
        e.growlTimer = rand(6, 15) * (e.kind === "commander" ? 0.6 : 1);
        this.onSound(e.kind === "commander" ? "commanderRoar" : "growl");
      }

      // Abyssal Warlock: holds behind the line and pulses battle-buffs (never onto itself).
      if (spec.support) {
        this.warlockAI(e, dt, spec, knightX, knightDead, villagers);
        continue;
      }
      // The Abyssal Overlord: a full multi-phase boss encounter.
      if (spec.boss) {
        this.bossAI(e, dt, knightX, knightDead, buildings);
        continue;
      }

      const aura = this.auraBoost(e);
      const speed = spec.speed * aura;
      const blockingWall = this.findBlockingWall(e, buildings);
      const knightDist = knightDead ? 9999 : Math.abs(knightX - e.x);
      const wallBetweenKnight = blockingWall !== null && Math.sign(knightX - blockingWall.x) !== Math.sign(e.x - blockingWall.x);
      const targetVillager = this.findVillagerTarget(e, villagers, blockingWall);

      if (blockingWall && Math.abs(blockingWall.x - e.x) <= spec.reach + 10) {
        e.facing = blockingWall.x >= e.x ? 1 : -1;
        e.state = "attack";
        if (e.attackTimer <= 0) {
          e.attackTimer = spec.attackPeriod * (aura > 1 ? 0.85 : 1);
          const destroyed = buildings.damage(blockingWall, spec.wallDamage);
          this.burstSparks(blockingWall.x - e.facing * 10, 24, -e.facing, "#e8b06a", 5);
          this.addPopup(blockingWall.x, 42, `-${spec.wallDamage}`, "#ff9878");
          if (spec.smash) {
            this.onSound("smash");
            this.rifts.requestShake(0.75);
            for (let k = 0; k < 6; k++) this.puff(blockingWall.x + rand(-14, 14), rand(2, 10), rand(-14, 14), rand(0.9, 1.6), 3);
          }
          if (destroyed) this.wallBreached(blockingWall, e);
        }
        continue;
      }

      if (!wallBetweenKnight && knightDist <= spec.reach + 4) {
        e.facing = knightX >= e.x ? 1 : -1;
        e.state = "attack";
        if (e.attackTimer <= 0) {
          e.attackTimer = spec.attackPeriod * (aura > 1 ? 0.85 : 1);
          this.onSound("enemyAttack");
          const dmg = Math.round(
            spec.damage * DIFFICULTY[this.difficulty].damage * (aura > 1 ? 1.12 : 1) * (e.buff > 0 ? 1.15 : 1),
          );
          this.onKnightHit(e, dmg);
        }
        continue;
      }

      if (targetVillager && Math.abs(targetVillager.x - e.x) <= spec.reach + 2) {
        e.facing = targetVillager.x >= e.x ? 1 : -1;
        e.state = "attack";
        if (e.attackTimer <= 0) {
          e.attackTimer = spec.attackPeriod;
          this.onSound("enemyAttack");
          const dmg = targetVillager.role === "guard" ? Math.round(spec.damage * 0.72) : spec.damage;
          villagers.damageVillager(targetVillager, dmg);
          this.burstSparks(targetVillager.x, 18, e.facing, "#ff8b6b", 4);
        }
        continue;
      }

      const targetStructure = this.findBlockingStructure(e, buildings);
      if (targetStructure && Math.abs(targetStructure.x - e.x) <= spec.reach + 14 && spec.role !== "swarm") {
        e.facing = targetStructure.x >= e.x ? 1 : -1;
        e.state = "attack";
        if (e.attackTimer <= 0) {
          e.attackTimer = spec.attackPeriod;
          const destroyed = buildings.damage(targetStructure, Math.round(spec.wallDamage * 0.7));
          this.burstSparks(targetStructure.x, 22, -e.facing, "#e8b06a", 4);
          if (destroyed) this.wallBreached(targetStructure, e);
        }
        continue;
      }

      // Group movement: commanded demons converge on the castle, stalkers hunt villagers,
      // everyone else balances the knight's position against their role's agenda.
      let goalX = WORLD.castleX;
      let speedScale = 1;
      if (blockingWall) goalX = blockingWall.x;
      else if (e.kind === "stalker" && targetVillager) goalX = targetVillager.x;
      // Breached demons storm the keep itself once no wall stands in their way.
      else if (this.castleInRange(e)) {
        this.castleAI(e, spec);
        continue;
      }
      // Director's retreat call: shattered swarm packs regroup at their rift.
      if (this.squadFallback && e.squad === "swarm" && e.aggroTimer <= 0) {
        const rift = this.rifts.byId(e.riftId);
        if (rift) goalX = rift.x + (e.x > rift.x ? 26 : -26);
      }
      else if (this.hasCommander() && e.kind !== "commander") goalX = this.commanderGoal(e);
      else if (!wallBetweenKnight && (knightDist < 120 || e.aggroTimer > 0) && spec.role !== "swarm") goalX = knightX;
      else if (targetVillager) goalX = targetVillager.x;
      // The commander holds just behind the front line, directing the push.
      if (e.kind === "commander") {
        const ahead = this.list.some(o => !o.dead && o !== e && Math.abs(o.x - e.x) < 60 && this.towardCastle(o.x, e.x));
        speedScale = ahead ? 0.45 : 1;
      }
      // attack positioning: J-shaped weave so packs don't form a single file
      const weave = Math.sin(e.animTime * 2.2 + e.id * 1.7) * 7;
      e.facing = goalX >= e.x ? 1 : -1;
      e.state = "march";
      e.x = clamp(e.x + (e.facing * speed * speedScale + weave) * dt, 32, WORLD.width - 32);
    }

    if (this.active && this.spawnQueue.length === 0 && this.list.every(e => e.dead)) {
      this.phase = "victory";
      this.raidsSurvived++;
      this.onMorale("invasionWon");
    }
  }

  private towardCastle(x: number, from: number): boolean {
    return Math.abs(x - WORLD.castleX) < Math.abs(from - WORLD.castleX);
  }

  /** Commanded demons push along the commander's banner toward the weakest point. */
  private commanderGoal(e: Enemy): number {
    const commander = this.list.find(c => !c.dead && c.kind === "commander");
    if (!commander) return WORLD.castleX;
    // Demons ahead of the commander press the castle; stragglers rally to him.
    return this.towardCastle(e.x, commander.x) ? WORLD.castleX : commander.x + Math.sign(WORLD.castleX - commander.x) * 40;
  }

  /** A wall or structure just collapsed: breach alert, dust, and a path recalculation. */
  private wallBreached(site: BuildingInstance, attacker: Enemy) {
    this.onSound("wallBreach");
    this.rifts.requestShake(0.95);
    this.addPopup(site.x, 52, "BREACH!", "#ffdf66");
    for (let k = 0; k < 10; k++) this.puff(site.x + rand(-18, 18), rand(2, 26), rand(-20, 20), rand(0.8, 1.5), 3);
    this.burstSparks(site.x, 30, -attacker.facing, "#e8b06a", 12);
    // Nearby demons re-evaluate their path through the gap.
    for (const e of this.list) {
      if (e.dead || e === attacker || e.state === "emerge" || e.state === "retreat") continue;
      if (Math.abs(e.x - site.x) < 150) e.attackTimer = Math.min(e.attackTimer, 0.15);
    }
  }

  /** Demons inside the breached perimeter storm the castle keep itself. */
  private castleInRange(e: Enemy): boolean {
    return Math.abs(e.x - WORLD.castleX) <= 56;
  }

  private castleAI(e: Enemy, spec: (typeof ENEMIES)[EnemyKind]) {
    e.facing = WORLD.castleX >= e.x ? 1 : -1;
    e.state = "attack";
    if (e.attackTimer <= 0) {
      e.attackTimer = spec.attackPeriod;
      const amount = Math.max(2, Math.round(spec.wallDamage * 0.55));
      this.onCastleHit(amount);
      this.onSound("castleHit");
      this.burstSparks(WORLD.castleX - e.facing * 40, 60, -e.facing, "#e8b06a", 6);
      this.addPopup(WORLD.castleX, 88, `-${amount}`, "#ff9878");
      this.rifts.requestShake(0.5);
    }
  }

  /** Warlock: trails the line, pulses buffs (never onto itself), exposed while channeling. */
  private warlockAI(
    e: Enemy, dt: number, spec: (typeof ENEMIES)[EnemyKind],
    knightX: number, knightDead: boolean,
    villagers: VillagerManager,
  ) {
    e.shockTimer -= dt;
    const castleDir = Math.sign(WORLD.castleX - e.x) || 1;
    const allies = this.list.filter(o => !o.dead && o !== e && !ENEMIES[o.kind].support && o.state !== "emerge" && o.state !== "dying");
    const nearAllies = allies.filter(o => Math.abs(o.x - e.x) <= 130);

    // Channel a pulse: telegraph, exposed, then empower everyone nearby
    if (e.windup > 0) {
      e.vulnerable = Math.max(e.vulnerable, 0.25);
      e.state = "attack";
      e.facing = castleDir as 1 | -1;
      if (e.windup - dt <= 0) {
        e.castPending = "";
        for (const o of nearAllies) {
          o.buff = 5;
          this.burstSparks(o.x, ENEMIES[o.kind].height * 0.6, 0, "#c084fc", 2);
        }
        this.onSound("warlockPulse");
        this.addPopup(e.x, spec.height + 14, "EMPOWERED", "#c084fc");
      }
      return;
    }
    if (e.castPending === "pulse") {
      e.windup = 1.0;
      return;
    }
    if (e.shockTimer <= 0 && nearAllies.length >= 2) {
      e.shockTimer = 8;
      e.castPending = "pulse";
      e.windup = 1.0;
      return;
    }

    // Melee reaction before positioning
    const knightDist = knightDead ? 9999 : Math.abs(knightX - e.x);
    if (knightDist <= spec.reach + 4) {
      e.facing = knightX >= e.x ? 1 : -1;
      e.state = "attack";
      if (e.attackTimer <= 0) {
        e.attackTimer = spec.attackPeriod;
        this.onSound("enemyAttack");
        this.onKnightHit(e, Math.round(spec.damage * DIFFICULTY[this.difficulty].damage));
      }
      return;
    }
    const targetVillager = this.findVillagerTarget(e, villagers, null);
    if (targetVillager && Math.abs(targetVillager.x - e.x) <= spec.reach + 2) {
      e.facing = targetVillager.x >= e.x ? 1 : -1;
      e.state = "attack";
      if (e.attackTimer <= 0) {
        e.attackTimer = spec.attackPeriod;
        this.onSound("enemyAttack");
        villagers.damageVillager(targetVillager, Math.round(spec.damage * DIFFICULTY[this.difficulty].damage));
      }
      return;
    }

    // Trail the front line; a warlock never throws itself onto walls
    const front = allies.length
      ? allies.reduce((best, o) => (Math.abs(o.x - WORLD.castleX) < Math.abs(best.x - WORLD.castleX) ? o : best))
      : null;
    const goalX = front ? front.x - castleDir * 74 : WORLD.castleX - castleDir * 110;
    e.facing = goalX >= e.x ? 1 : -1;
    e.state = "march";
    e.x = clamp(e.x + e.facing * spec.speed * 0.9 * dt, 32, WORLD.width - 32);
  }

  /** The Abyssal Overlord: three readable phases, telegraphed smashes and shockwaves. */
  private bossAI(e: Enemy, dt: number, knightX: number, knightDead: boolean, buildings: BuildingManager) {
    const spec = ENEMIES.overlord;
    const ratio = e.hp / e.maxHp;
    if (e.bossPhase === 1 && ratio <= 0.65) {
      e.bossPhase = 2;
      this.onSound("bossPhase");
      this.addPopup(e.x, spec.height + 30, "THE BURNING CORE", "#ff8c26");
      this.rifts.requestShake(0.8);
    } else if (e.bossPhase === 2 && ratio <= 0.3) {
      e.bossPhase = 3;
      this.onSound("bossPhase");
      this.addPopup(e.x, spec.height + 30, "THE LAST INFERNO", "#ff5a3a");
      this.rifts.requestShake(0.9);
    }

    // Execute the queued special once its telegraph expires
    if (e.windup > 0) {
      e.state = "attack";
      if (e.windup - dt <= 0 && e.castPending) {
        const pending = e.castPending;
        e.castPending = "";
        if (pending === "melee") {
          this.onSound("enemyAttack");
          const dmg = Math.round(spec.damage * DIFFICULTY[this.difficulty].damage * (e.bossPhase >= 3 ? 1.3 : 1));
          if (Math.abs(knightX - e.x) <= spec.reach + 10 && !knightDead) this.onKnightHit(e, dmg);
          const wall = this.findBlockingWall(e, buildings);
          if (wall && Math.abs(wall.x - e.x) <= spec.reach + 12) {
            const destroyed = buildings.damage(wall, spec.wallDamage);
            this.burstSparks(wall.x, 30, -e.facing, "#e8b06a", 8);
            if (destroyed) this.wallBreached(wall, e);
          }
          if (e.bossPhase >= 3) {
            e.vulnerable = 1.5;
            this.addPopup(e.x, spec.height + 16, "CORE EXPOSED", "#ffd85a");
          }
        } else if (pending === "shock") {
          this.onSound("smash");
          this.rifts.requestShake(1);
          for (let i = 0; i < 22; i++) this.burstSparks(e.x + rand(-120, 120), rand(2, 14), Math.random() < 0.5 ? -1 : 1, "#e8b06a", 1);
          for (let k = 0; k < 8; k++) this.puff(e.x + rand(-110, 110), rand(2, 10), rand(-16, 16), rand(0.8, 1.5), 3);
          if (Math.abs(knightX - e.x) <= 150 && !knightDead) {
            this.onKnightHit(e, Math.round(30 * DIFFICULTY[this.difficulty].damage));
            this.addPopup(knightX, 40, "SHOCKWAVE", "#ff9878");
          }
          if (e.bossPhase >= 3) e.vulnerable = 1.5;
        } else if (pending === "inferno") {
          this.onSound("fireErupt");
          this.rifts.requestShake(0.7);
          for (let i = 0; i < 26; i++) this.burstSparks(e.x + rand(-130, 130), rand(2, 46), Math.random() < 0.5 ? -1 : 1, "#ff6c1c", 1);
          for (let k = 0; k < 8; k++) this.puff(e.x + rand(-120, 120), rand(4, 30), rand(-14, 14), rand(1, 1.8), 4);
          if (Math.abs(knightX - e.x) <= 110 && !knightDead) {
            this.onKnightHit(e, Math.round(18 * DIFFICULTY[this.difficulty].damage));
          }
        }
      }
      return;
    }

    // Attack cadence: telegraphed melee, walls, phase-specific specials
    e.attackTimer -= dt;
    e.shockTimer -= dt;
    if (e.bossPhase >= 2) {
      e.infernoTimer = (e.infernoTimer ?? 5) - dt;
      if (e.infernoTimer <= 0) {
        e.infernoTimer = 5.5;
        e.castPending = "inferno";
        e.windup = 1.0;
        this.addPopup(e.x, spec.height + 16, "INFERNO RISING", "#ff8c26");
        return;
      }
    }
    if (e.shockTimer <= 0) {
      e.shockTimer = 9;
      e.castPending = "shock";
      e.windup = 0.8;
      this.addPopup(e.x, spec.height + 16, "SHOCKWAVE INCOMING", "#ffd85a");
      return;
    }
    const blockingWall = this.findBlockingWall(e, buildings);
    if (blockingWall && Math.abs(blockingWall.x - e.x) <= spec.reach + 12) {
      if (e.attackTimer <= 0) {
        e.attackTimer = spec.attackPeriod * (e.bossPhase >= 2 ? 0.8 : 1);
        e.castPending = "melee";
        e.windup = 0.6;
        e.facing = blockingWall.x >= e.x ? 1 : -1;
      }
      return;
    }
    if (!knightDead && Math.abs(knightX - e.x) <= spec.reach + 8) {
      if (e.attackTimer <= 0) {
        e.attackTimer = spec.attackPeriod * (e.bossPhase >= 2 ? 0.8 : 1);
        e.castPending = "melee";
        e.windup = 0.6;
        e.facing = knightX >= e.x ? 1 : -1;
      }
      return;
    }

    // Heavy march on the keep
    if (spec.stomps) {
      e.stepTimer -= dt;
      if (e.stepTimer <= 0) {
        e.stepTimer = 1.05;
        this.onSound("demonStep");
        this.rifts.requestShake(0.5);
      }
    }
    e.growlTimer -= dt;
    if (e.growlTimer <= 0) {
      e.growlTimer = 9;
      this.onSound("bossRoar");
    }
    const goalX = blockingWall ? blockingWall.x : this.castleInRange(e) ? WORLD.castleX : WORLD.castleX;
    const speed = spec.speed * (e.bossPhase >= 3 ? 1.3 : 1);
    e.facing = goalX >= e.x ? 1 : -1;
    e.state = "march";
    e.x = clamp(e.x + e.facing * speed * dt, 32, WORLD.width - 32);
  }

  /** Army director: reads the tide of battle and bends squad behaviour accordingly. */
  private directorTick() {
    const alive = this.list.filter(x => !x.dead && x.state !== "emerge").length;
    // Broken horde: surviving swarm demons fall back to their rifts to regroup.
    const wasFallback = this.squadFallback;
    this.squadFallback = this.waveTotal > 6 && alive > 0 && alive < this.waveTotal * 0.22;
    if (this.squadFallback && !wasFallback) this.addPopup(WORLD.castleX, 108, "THE HORDE WAVERS", "#c8b8d8");
  }

  private findBlockingWall(e: Enemy, buildings: BuildingManager): BuildingInstance | null {
    // Stalkers are flankers: they slip past walls entirely.
    if (e.kind === "stalker") return null;
    let best: BuildingInstance | null = null;
    let bestDist = Infinity;
    for (const w of buildings.operational("wall")) {
      const towardCastle = Math.sign(WORLD.castleX - e.x);
      if (towardCastle !== 0 && Math.sign(w.x - e.x) !== towardCastle && Math.abs(w.x - e.x) > 22) continue;
      const d = Math.abs(w.x - e.x);
      if (d < bestDist) {
        bestDist = d;
        best = w;
      }
    }
    return best;
  }

  private findBlockingStructure(e: Enemy, buildings: BuildingManager): BuildingInstance | null {
    let best: BuildingInstance | null = null;
    let dist = 38;
    for (const b of buildings.operational()) {
      if (b.kind === "wall" || b.kind === "archerTower") continue;
      const d = Math.abs(b.x - e.x);
      if (d < dist) {
        dist = d;
        best = b;
      }
    }
    return best;
  }

  private findVillagerTarget(e: Enemy, villagers: VillagerManager, wall: BuildingInstance | null): Villager | null {
    // Stalkers hunt the softest targets deep inside the kingdom.
    let bestDist = e.kind === "stalker" ? 175 : 110;
    let best: Villager | null = null;
    for (const v of villagers.list) {
      if (v.yOffset > 12 || v.state === "shelter") continue;
      if (wall && e.kind !== "stalker" && Math.sign(v.x - wall.x) !== Math.sign(e.x - wall.x)) continue;
      const d = Math.abs(v.x - e.x) - (e.kind === "imp" && v.role !== "guard" ? 20 : 0);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  restore(saved?: Partial<WorldProgressSave>, castleLevel = 1) {
    this.list.length = 0;
    this.spawnQueue.length = 0;
    this.popups.length = 0;
    this.sparks.length = 0;
    this.smoke.length = 0;
    this.rifts.restore(saved?.rifts);
    this.day = saved && Number.isInteger(saved.day) && saved.day! >= 1 ? saved.day! : 1;
    this.raidsSurvived = saved && Number.isInteger(saved.raidsSurvived) && saved.raidsSurvived! >= 0 ? saved.raidsSurvived! : 0;
    this.lastRaidDay = saved && Number.isInteger(saved.lastRaidDay) && saved.lastRaidDay! >= 0 ? saved.lastRaidDay! : 0;
    this.rewardedDay = saved && Number.isInteger(saved.rewardedDay) ? saved.rewardedDay! : 0;
    this.commanders = saved && Number.isInteger(saved.commanders) && saved.commanders! >= 0 ? saved.commanders! : 0;
    this.prevHour = typeof saved?.hour === "number" && Number.isFinite(saved.hour) ? saved.hour : 8.6;
    this.phase = "calm";
    this.spawned = 0;
    this.defeated = 0;
    this.waveTotal = 0;
    this.stage = null;
    this.plan = null;
    this.stageTimer = 0;

    const hour = this.prevHour;
    const midInvasion = saved?.invasion && Array.isArray(saved.demons) && saved.demons.length > 0 &&
      (hour >= RIFT_HOURS.openingEnd || hour < RIFT_HOURS.retreatHour);
    if (midInvasion) {
      const invasion = saved.invasion!;
      this.waveTotal = Math.max(1, Math.round(invasion.total) || 0);
      this.spawned = Math.max(0, Math.round(invasion.spawned) || saved.demons!.length);
      this.defeated = Math.max(0, Math.round(invasion.defeated) || 0);
      this.rifts.designate(invasion.riftIds);
      this.siegeType = invasion.siegeType ?? "swarm";
      this.lastRaidDay = this.day;
      this.phase = "defend";
      // An abyssal night resumes with the Overlord, at his saved health, once reachable.
      if (invasion.riftIds.includes("rift_abyss")) {
        this.pendingBoss = !saved.boss?.hp;
        this.restoredBossHp = typeof saved.boss?.hp === "number" ? saved.boss.hp : null;
      }
      for (const d of saved.demons!) {
        if (!(d.k in ENEMIES)) continue;
        const spec = ENEMIES[d.k];
        this.list.push({
          id: this.nextId++, kind: d.k, role: spec.role, x: clamp(d.x, 32, WORLD.width - 32), vx: 0,
          facing: d.f === 1 ? 1 : -1, side: d.s, riftId: "",
          hp: clamp(Math.round(d.hp) || spec.maxHp, 1, spec.maxHp), maxHp: spec.maxHp,
          state: "march", dead: false, deathAge: 0, hitFlash: 0,
          attackTimer: 0.5, staggerTimer: 0, animTime: rand(0, 4),
          emergeAge: spec.emergeSeconds, landingAge: 0.5, roarAge: 0, aggroTimer: 0, fled: false,
          stepTimer: 0, growlTimer: rand(3, 9),
          windup: 0, buff: 0, vulnerable: 0,
          squad: spec.support ? "support" : spec.role === "swarm" ? "swarm" : spec.role === "siege" ? "siege" : "assault",
          bossPhase: spec.boss ? 1 : 0, shockTimer: 6, castPending: "",
        });
      }
      // Continue the remaining emergence budget stage by stage so nothing duplicates.
      const plan = buildNightPlan(this.day, castleLevel);
      this.plan = plan;
      const slices = stageComposition(plan);
      const gates = this.rifts.activeGates();
      const sizes = { awakening: slices.awakening.length, assault: slices.assault.length, siege: slices.siege.length };
      const spawned = this.spawned;
      let stage: InvasionStage = spawned < sizes.awakening ? "awakening" : spawned < sizes.awakening + sizes.assault ? "assault" : "siege";
      this.stage = stage;
      const consumed = { awakening: 0, assault: 0, siege: 0 };
      for (const s of ["awakening", "assault", "siege"] as InvasionStage[]) {
        if (s === stage) break;
        consumed[s] = sizes[s];
      }
      const pending = spawned - consumed.awakening - consumed.assault;
      slices[stage].slice(Math.max(0, pending)).forEach((kind, i) => {
        const rift = gates[i % Math.max(1, gates.length)];
        if (rift) this.spawnQueue.push({ kind, riftId: rift.id, delay: 1.2 + i * 2.0, index: spawned + i });
      });
      void stage;
    } else {
      this.rifts.restore(saved?.rifts);
    }
  }

  snapshot(hour: number, castleLevel = 1): WorldProgressSave {
    void castleLevel;
    const midInvasion = this.active;
    return {
      day: this.day,
      hour: Math.round(hour * 100) / 100,
      raidsSurvived: this.raidsSurvived,
      lastRaidDay: this.lastRaidDay,
      rewardedDay: this.rewardedDay,
      commanders: this.commanders,
      rifts: this.rifts.snapshot(),
      invasion: midInvasion
        ? {
            riftIds: this.rifts.activeGates().map(r => r.id),
            spawned: this.spawned,
            defeated: this.defeated,
            total: this.waveTotal,
            stage: this.stage ?? undefined,
            siegeType: this.siegeType ?? undefined,
          }
        : undefined,
      boss: (() => {
        const boss = this.bossId !== null ? this.list.find(e => e.id === this.bossId && !e.dead) : undefined;
        return boss ? { hp: Math.round(boss.hp) } : undefined;
      })(),
      demons: midInvasion
        ? this.list.filter(e => !e.dead && e.state !== "emerge").map(e => ({
            k: e.kind, x: Math.round(e.x), hp: Math.round(e.hp), f: e.facing, s: e.side,
          }))
        : undefined,
    };
  }
}
