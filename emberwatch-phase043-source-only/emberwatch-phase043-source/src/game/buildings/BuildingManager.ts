import { clamp } from "../core/math";
import type { ResourceCost } from "../economy/EconomyConfig";
import { BUILD_SITES, BUILDINGS, type BuildingKind, type BuildSiteSpec } from "./BuildingConfig";

export interface BuildingInstance {
  siteId: string;
  x: number;
  side: "west" | "east";
  kind: BuildingKind;
  level: number;
  hp: number;
  maxHp: number;
  /** 0..1 construction or upgrade progress. 1 = operational. */
  progress: number;
  /** True when reduced to 0 HP (ruins awaiting repair). */
  ruined: boolean;
  /** Short hit-shake & rubble feedback timers. */
  hitFlash: number;
  destroyAge: number;
  /** Accumulator for construction dust particles. */
  dustPhase: number;
}

export interface BuildingSave {
  siteId: string;
  kind: BuildingKind;
  level: number;
  hp: number;
  progress: number;
  ruined?: boolean;
}

export type BuildingSound = "build" | "upgrade" | "wallHit" | "wallBreak";

/** Manages placed structures, construction stages, upgrades, wall health, and repairs. */
export class BuildingManager {
  private map = new Map<string, BuildingInstance>();
  onSound: (cue: BuildingSound) => void = () => {};

  get all(): BuildingInstance[] {
    return Array.from(this.map.values());
  }

  atSite(siteId: string): BuildingInstance | undefined {
    return this.map.get(siteId);
  }

  siteById(siteId: string): BuildSiteSpec | undefined {
    return BUILD_SITES.find(s => s.id === siteId);
  }

  /** Finds a site or placed building clicked on the playfield. */
  hitTest(worldX: number, aboveGround: number): BuildSiteSpec | null {
    for (const site of BUILD_SITES) {
      const b = this.map.get(site.id);
      const halfW = b ? Math.max(20, BUILDINGS[b.kind].width * 0.52) : 18;
      const maxH = b ? BUILDINGS[b.kind].height + 8 : 28;
      if (Math.abs(worldX - site.x) <= halfW && aboveGround >= -4 && aboveGround <= maxH) return site;
    }
    return null;
  }

  nearestSite(worldX: number, maxDistance = 75): BuildSiteSpec | null {
    let best: BuildSiteSpec | null = null;
    let dist = maxDistance;
    for (const site of BUILD_SITES) {
      const d = Math.abs(worldX - site.x);
      if (d < dist) {
        dist = d;
        best = site;
      }
    }
    return best;
  }

  /** Highest operational Workshop level (0 if none built yet). */
  get workshopLevel(): number {
    let max = 0;
    for (const b of this.map.values()) {
      if (b.kind === "workshop" && b.progress >= 1 && !b.ruined) max = Math.max(max, b.level);
    }
    return max;
  }

  get storageLevelsTotal(): number {
    let sum = 0;
    for (const b of this.map.values()) {
      if (b.kind === "storage" && b.progress >= 1 && !b.ruined) sum += b.level;
    }
    return sum;
  }

  get farmLevelsTotal(): number {
    let sum = 0;
    for (const b of this.map.values()) {
      if (b.kind === "farm" && b.progress >= 1 && !b.ruined) sum += b.level;
    }
    return sum;
  }

  get buildSpeedBonus(): number {
    return this.workshopLevel >= 3 ? 1.4 : this.workshopLevel >= 1 ? 1.15 : 1;
  }

  operational(kind?: BuildingKind): BuildingInstance[] {
    const out: BuildingInstance[] = [];
    for (const b of this.map.values()) {
      if (b.progress >= 1 && !b.ruined && (!kind || b.kind === kind)) out.push(b);
    }
    return out;
  }

  /** Operational walls on a given side, sorted outermost-first so enemies hit outer walls first. */
  wallsOn(side: "west" | "east"): BuildingInstance[] {
    return this.operational("wall")
      .filter(w => w.side === side)
      .sort((a, b) => (side === "west" ? a.x - b.x : b.x - a.x));
  }

  constructing(): BuildingInstance[] {
    return this.all.filter(b => b.progress < 1 && !b.ruined);
  }

  damaged(): BuildingInstance[] {
    return this.all.filter(b => (b.ruined || b.hp < b.maxHp) && b.progress >= 1);
  }

  /** Nearest Storage building (or castleX if no storage built). */
  depositX(fromX: number, castleX: number): number {
    let bestX = castleX;
    let bestD = Math.abs(fromX - castleX);
    for (const b of this.operational("storage")) {
      const d = Math.abs(fromX - b.x);
      if (d < bestD) {
        bestD = d;
        bestX = b.x;
      }
    }
    return bestX;
  }

  build(siteId: string, kind: BuildingKind, pay: (cost: ResourceCost) => boolean): boolean {
    const site = this.siteById(siteId);
    if (!site || this.map.has(siteId) || !site.allowed.includes(kind)) return false;
    const spec = BUILDINGS[kind].levels[0];
    if (!pay(spec.cost)) return false;
    this.map.set(siteId, {
      siteId, x: site.x, side: site.side, kind, level: 1,
      hp: Math.round(spec.maxHp * 0.4), maxHp: spec.maxHp,
      progress: 0.05, ruined: false, hitFlash: 0, destroyAge: 0, dustPhase: 0,
    });
    this.onSound("build");
    return true;
  }

  upgrade(siteId: string, pay: (cost: ResourceCost) => boolean): boolean {
    const b = this.map.get(siteId);
    if (!b || b.ruined || b.progress < 1) return false;
    const next = BUILDINGS[b.kind].levels[b.level];
    if (!next || !pay(next.cost)) return false;
    b.level++;
    b.maxHp = next.maxHp;
    b.hp = Math.max(b.hp, Math.round(next.maxHp * 0.65));
    b.progress = 0.2;
    this.onSound("upgrade");
    return true;
  }

  repairCost(b: BuildingInstance): ResourceCost {
    const ratio = b.ruined ? 0.6 : clamp((b.maxHp - b.hp) / b.maxHp, 0.15, 0.7);
    const base = BUILDINGS[b.kind].levels[b.level - 1].cost;
    const wood = Math.max(2, Math.ceil((base.wood ?? 6) * ratio * 0.6));
    const stone = (base.stone ?? 0) > 0 ? Math.max(1, Math.ceil((base.stone ?? 0) * ratio * 0.5)) : 0;
    return stone > 0 ? { wood, stone } : { wood };
  }

  repair(siteId: string, pay: (cost: ResourceCost) => boolean): boolean {
    const b = this.map.get(siteId);
    if (!b || (!b.ruined && b.hp >= b.maxHp)) return false;
    if (!pay(this.repairCost(b))) return false;
    b.ruined = false;
    b.hp = b.maxHp;
    b.destroyAge = 0;
    if (b.progress < 1) b.progress = 1;
    this.onSound("build");
    return true;
  }

  /** Called by a working builder hammering this structure. */
  workOn(b: BuildingInstance, dt: number) {
    if (b.ruined) return;
    if (b.progress < 1) {
      const dur = BUILDINGS[b.kind].levels[b.level - 1].buildSeconds;
      b.progress = Math.min(1, b.progress + (dt * 2.2 * this.buildSpeedBonus) / dur);
      b.hp = Math.min(b.maxHp, Math.round(b.maxHp * (0.4 + 0.6 * b.progress)));
      b.dustPhase += dt;
      if (b.progress >= 1) {
        b.hp = b.maxHp;
        this.onSound("upgrade");
      }
    } else if (b.hp < b.maxHp) {
      b.hp = Math.min(b.maxHp, b.hp + dt * 16 * this.buildSpeedBonus);
      b.dustPhase += dt;
    }
  }

  damage(b: BuildingInstance, amount: number): boolean {
    if (b.ruined || amount <= 0) return false;
    b.hp = Math.max(0, b.hp - amount);
    b.hitFlash = 0.25;
    if (b.hp <= 0) {
      b.ruined = true;
      b.destroyAge = 0.01;
      this.onSound("wallBreak");
      return true;
    }
    this.onSound("wallHit");
    return false;
  }

  update(dt: number) {
    for (const b of this.map.values()) {
      b.hitFlash = Math.max(0, b.hitFlash - dt);
      if (b.ruined && b.destroyAge > 0) b.destroyAge = Math.min(2, b.destroyAge + dt);
      if (!b.ruined && b.progress < 1) {
        // Gentle baseline progress so construction never stalls even if all workers are busy; workers multiply speed!
        const dur = BUILDINGS[b.kind].levels[b.level - 1].buildSeconds;
        b.progress = Math.min(1, b.progress + (dt * 0.35 * this.buildSpeedBonus) / dur);
        b.hp = Math.min(b.maxHp, Math.round(b.maxHp * (0.4 + 0.6 * b.progress)));
        b.dustPhase += dt * 0.4;
        if (b.progress >= 1) {
          b.hp = b.maxHp;
          this.onSound("upgrade");
        }
      }
    }
  }

  restore(saved?: BuildingSave[]) {
    this.map.clear();
    if (!Array.isArray(saved)) return;
    for (const item of saved) {
      if (!item || typeof item.siteId !== "string") continue;
      const site = this.siteById(item.siteId);
      const spec = BUILDINGS[item.kind];
      if (!site || !spec || !site.allowed.includes(item.kind)) continue;
      const level = clamp(Math.floor(Number(item.level) || 1), 1, spec.levels.length);
      const maxHp = spec.levels[level - 1].maxHp;
      const ruined = Boolean(item.ruined) || Number(item.hp) <= 0;
      const hp = ruined ? 0 : clamp(Math.round(Number(item.hp) || maxHp), 1, maxHp);
      const progress = clamp(Number(item.progress) || 1, 0.05, 1);
      this.map.set(site.id, {
        siteId: site.id, x: site.x, side: site.side, kind: item.kind, level,
        hp, maxHp, progress, ruined, hitFlash: 0, destroyAge: ruined ? 2 : 0, dustPhase: 0,
      });
    }
  }

  snapshot(): BuildingSave[] {
    return this.all.map(b => ({
      siteId: b.siteId, kind: b.kind, level: b.level, hp: Math.round(b.hp),
      progress: Math.round(b.progress * 100) / 100, ruined: b.ruined || undefined,
    }));
  }
}
