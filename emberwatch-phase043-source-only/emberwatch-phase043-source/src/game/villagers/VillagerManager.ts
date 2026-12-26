import { WORLD } from "../config";
import { clamp } from "../core/math";
import { ECONOMY, type ResourceCost } from "../economy/EconomyConfig";
import type { ResourceKind, ResourceStore } from "../economy/Resources";
import { BUILDINGS, TOWER_ARROW_DAMAGE, TOWER_RANGE } from "../buildings/BuildingConfig";
import type { BuildingInstance, BuildingManager } from "../buildings/BuildingManager";
import type { Enemy } from "../enemies/EnemyManager";
import { ROLES, type VillagerRole, type VillagerState } from "./VillagerConfig";

export interface Villager {
  id: number;
  role: VillagerRole;
  x: number;
  yOffset: number;
  facing: 1 | -1;
  state: VillagerState;
  siteId: string | null;
  hp: number;
  maxHp: number;
  carry: { kind: ResourceKind; amount: number } | null;
  workTimer: number;
  attackCooldown: number;
  animTime: number;
  hurtTimer: number;
  alertTimer: number;
  /** Slight personal spacing offset so villagers never stack on identical pixels. */
  slotOffset: number;
  patrolDir: 1 | -1;
}

export interface VillagerSave {
  id: number;
  role: VillagerRole;
  siteId: string | null;
  x: number;
}

export interface ArrowShot {
  fromX: number;
  fromY: number;
  target: Enemy;
  damage: number;
}

export type VillagerSound = "chop" | "mine" | "build" | "farm" | "bow" | "guardHit";

/** Efficient AI state machine for Workers, Lumberjacks, Farmers, Archers, and Guards. */
export class VillagerManager {
  readonly list: Villager[] = [];
  private nextId = 1;
  onSound: (cue: VillagerSound) => void = () => {};
  onArrow: (shot: ArrowShot) => void = () => {};
  onDeposit: (x: number, kind: ResourceKind, amount: number) => void = () => {};
  onGuardStrike: (guard: Villager, enemy: Enemy, damage: number) => void = () => {};

  constructor() {
    this.seedPioneers();
  }

  seedPioneers() {
    this.list.length = 0;
    this.nextId = 1;
    this.spawn("worker", WORLD.castleX - 38);
    this.spawn("worker", WORLD.castleX + 44);
  }

  maxPopulation(castleLevel: number, farmLevelsTotal: number): number {
    return Math.min(
      ECONOMY.maxPopHardCap,
      ECONOMY.basePop + (castleLevel - 1) * ECONOMY.popPerCastleLevel + farmLevelsTotal * ECONOMY.popPerFarmLevel,
    );
  }

  count(role?: VillagerRole): number {
    return role ? this.list.filter(v => v.role === role).length : this.list.length;
  }

  assignedCount(siteId: string): number {
    return this.list.filter(v => v.siteId === siteId).length;
  }

  recruit(role: VillagerRole, maxPop: number, pay: (cost: ResourceCost) => boolean, buildings: BuildingManager): Villager | null {
    if (this.list.length >= maxPop) return null;
    if (!pay(ROLES[role].cost)) return null;
    const v = this.spawn(role, WORLD.castleX + (this.list.length % 2 ? 18 : -18));
    this.assignBestSite(v, buildings);
    return v;
  }

  reassignWorker(newRole: Exclude<VillagerRole, "worker">, pay: (cost: ResourceCost) => boolean, buildings: BuildingManager): boolean {
    const worker = this.list.find(v => v.role === "worker" && !v.siteId) ?? this.list.find(v => v.role === "worker");
    if (!worker) return false;
    const diffCost: ResourceCost = {
      coins: Math.max(0, (ROLES[newRole].cost.coins ?? 0) - 6),
      wood: ROLES[newRole].cost.wood,
    };
    if (!pay(diffCost)) return false;
    worker.role = newRole;
    worker.maxHp = ROLES[newRole].maxHp;
    worker.hp = worker.maxHp;
    worker.carry = null;
    worker.siteId = null;
    this.assignBestSite(worker, buildings);
    return true;
  }

  private spawn(role: VillagerRole, x: number, siteId: string | null = null, id?: number): Villager {
    const assignedId = id ?? this.nextId++;
    this.nextId = Math.max(this.nextId, assignedId + 1);
    const spec = ROLES[role];
    const v: Villager = {
      id: assignedId, role, x: clamp(x, 60, WORLD.width - 60), yOffset: 0,
      facing: assignedId % 2 ? 1 : -1, state: "idle", siteId,
      hp: spec.maxHp, maxHp: spec.maxHp, carry: null,
      workTimer: 0, attackCooldown: 0, animTime: assignedId * 0.7,
      hurtTimer: 0, alertTimer: 0, slotOffset: ((assignedId * 11) % 21) - 10,
      patrolDir: assignedId % 2 ? 1 : -1,
    };
    this.list.push(v);
    return v;
  }

  private assignBestSite(v: Villager, buildings: BuildingManager) {
    if (v.siteId) {
      const existing = buildings.atSite(v.siteId);
      if (existing && !existing.ruined && existing.progress >= 1 && BUILDINGS[existing.kind].role === v.role) return;
      v.siteId = null;
    }
    const candidates = buildings.operational().filter(b => {
      if (BUILDINGS[b.kind].role !== v.role) return false;
      const slots = BUILDINGS[b.kind].levels[b.level - 1].slots;
      return this.assignedCount(b.siteId) < slots;
    });
    if (candidates.length === 0) return;
    candidates.sort((a, b) => Math.abs(a.x - v.x) - Math.abs(b.x - v.x));
    v.siteId = candidates[0].siteId;
  }

  damageVillager(v: Villager, raw: number): boolean {
    v.hp = Math.max(0, v.hp - raw);
    v.hurtTimer = 0.25;
    v.alertTimer = 2.0;
    if (v.hp <= 0) {
      const idx = this.list.indexOf(v);
      if (idx >= 0) this.list.splice(idx, 1);
      return true;
    }
    return false;
  }

  private moveToward(v: Villager, targetX: number, dt: number, speedMul = 1): boolean {
    const dx = targetX - v.x;
    if (Math.abs(dx) <= 2.5) {
      v.x = targetX;
      return true;
    }
    v.facing = dx > 0 ? 1 : -1;
    v.x = clamp(v.x + v.facing * ROLES[v.role].speed * speedMul * dt, 56, WORLD.width - 56);
    return false;
  }

  /** @param danger true during evening prep / night raids */
  update(
    dt: number,
    hour: number,
    raidActive: boolean,
    buildings: BuildingManager,
    resources: ResourceStore,
    enemies: Enemy[],
  ) {
    const evening = hour >= 17.4 || hour < 4.8;
    const danger = evening || raidActive;
    const constructing = buildings.constructing();
    const damagedWalls = buildings.damaged().filter(b => !b.ruined);

    for (const v of this.list) {
      v.animTime += dt;
      v.hurtTimer = Math.max(0, v.hurtTimer - dt);
      v.alertTimer = Math.max(0, v.alertTimer - dt);
      v.attackCooldown = Math.max(0, v.attackCooldown - dt);
      v.yOffset = 0;

      // Refresh job assignment when new buildings finish
      this.assignBestSite(v, buildings);

      // Threat check for non-combat villagers
      const nearestThreat = this.findNearestEnemy(v.x, enemies, 130);
      if (!ROLES[v.role].combat && (nearestThreat || danger)) {
        if (nearestThreat) v.alertTimer = 1.6;
        // If carrying something and no enemy right next to them, drop it off at castle shelter
        const shelterX = WORLD.castleX + clamp(v.slotOffset * 3.4, -44, 44);
        const fleeSpeed = nearestThreat ? 1.45 : 1.15;
        if (this.moveToward(v, shelterX, dt, fleeSpeed)) {
          if (v.carry) {
            const added = resources.deposit(v.carry.kind, v.carry.amount);
            if (added > 0) this.onDeposit(v.x, v.carry.kind, added);
            v.carry = null;
          }
          v.state = nearestThreat ? "flee" : "shelter";
          // Heal gently inside shelter
          v.hp = Math.min(v.maxHp, v.hp + dt * 4);
        } else {
          v.state = nearestThreat ? "flee" : "move";
        }
        continue;
      }

      if (v.role === "archer") {
        this.updateArcher(v, dt, danger, buildings, enemies);
        continue;
      }
      if (v.role === "guard") {
        this.updateGuard(v, dt, danger, buildings, enemies);
        continue;
      }

      // Civilian daytime roles: carry resource back if holding one
      if (v.carry) {
        const dropX = buildings.depositX(v.x, WORLD.castleX) + v.slotOffset * 0.5;
        v.state = "carry";
        if (this.moveToward(v, dropX, dt)) {
          const added = resources.deposit(v.carry.kind, v.carry.amount);
          if (added > 0) this.onDeposit(dropX, v.carry.kind, added);
          v.carry = null;
          v.state = "idle";
        }
        continue;
      }

      if (v.role === "worker") {
        this.updateWorker(v, dt, constructing, damagedWalls, buildings);
      } else if (v.role === "lumberjack") {
        this.updateLumberjack(v, dt, buildings);
      } else if (v.role === "farmer") {
        this.updateFarmer(v, dt, buildings);
      }
    }
  }

  private updateWorker(
    v: Villager,
    dt: number,
    constructing: BuildingInstance[],
    damaged: BuildingInstance[],
    buildings: BuildingManager,
  ) {
    // Priority 1: construct unfinished buildings
    if (constructing.length > 0) {
      const job = constructing.reduce((best, cur) => (Math.abs(cur.x - v.x) < Math.abs(best.x - v.x) ? cur : best));
      const standX = job.x + (v.slotOffset >= 0 ? 14 : -14);
      if (this.moveToward(v, standX, dt, 1.1)) {
        v.facing = job.x >= v.x ? 1 : -1;
        v.state = "work";
        buildings.workOn(job, dt);
        v.workTimer += dt;
        if (v.workTimer >= 0.72) {
          v.workTimer = 0;
          this.onSound("build");
        }
      } else v.state = "move";
      return;
    }

    // Priority 2: repair damaged structures
    if (damaged.length > 0) {
      const job = damaged.reduce((best, cur) => (Math.abs(cur.x - v.x) < Math.abs(best.x - v.x) ? cur : best));
      const standX = job.x + (v.slotOffset >= 0 ? 12 : -12);
      if (this.moveToward(v, standX, dt)) {
        v.facing = job.x >= v.x ? 1 : -1;
        v.state = "work";
        buildings.workOn(job, dt);
        v.workTimer += dt;
        if (v.workTimer >= 0.78) {
          v.workTimer = 0;
          this.onSound("build");
        }
      } else v.state = "move";
      return;
    }

    // Priority 3: mine at assigned Stone Quarry
    const quarry = v.siteId ? buildings.atSite(v.siteId) : undefined;
    if (quarry && quarry.kind === "quarry" && quarry.progress >= 1 && !quarry.ruined) {
      const mineX = quarry.x + (v.slotOffset >= 0 ? 10 : -10);
      if (this.moveToward(v, mineX, dt)) {
        v.facing = quarry.x >= v.x ? 1 : -1;
        v.state = "work";
        v.workTimer += dt;
        if (Math.floor((v.workTimer - dt) / 0.85) !== Math.floor(v.workTimer / 0.85)) this.onSound("mine");
        if (v.workTimer >= 4.2) {
          v.workTimer = 0;
          v.carry = { kind: "stone", amount: ECONOMY.yields.quarry[quarry.level - 1] };
          v.state = "carry";
        }
      } else v.state = "move";
      return;
    }

    // Otherwise patrol/tend near the castle courtyard so workers look alive
    const home = WORLD.castleX + v.slotOffset * 4.5 + Math.sin(v.animTime * 0.25 + v.id) * 28;
    if (Math.abs(home - v.x) > 8) {
      this.moveToward(v, home, dt, 0.55);
      v.state = "move";
    } else v.state = "idle";
  }

  private updateLumberjack(v: Villager, dt: number, buildings: BuildingManager) {
    const camp = v.siteId ? buildings.atSite(v.siteId) : buildings.operational("lumber")[0];
    // Trees sit outside castleClearance + 40; pick a nearby chopping tree on the camp's side
    const treeX = camp ? camp.x + (camp.side === "east" ? 34 : -34) + v.slotOffset * 0.5 : WORLD.castleX + 260 + v.slotOffset;
    const yieldAmt = camp ? ECONOMY.yields.lumber[camp.level - 1] : 3;
    if (this.moveToward(v, treeX, dt)) {
      v.facing = treeX >= (camp?.x ?? WORLD.castleX) ? 1 : -1;
      v.state = "work";
      v.workTimer += dt;
      if (Math.floor((v.workTimer - dt) / 0.78) !== Math.floor(v.workTimer / 0.78)) this.onSound("chop");
      if (v.workTimer >= 3.8) {
        v.workTimer = 0;
        v.carry = { kind: "wood", amount: yieldAmt };
        v.state = "carry";
      }
    } else v.state = "move";
  }

  private updateFarmer(v: Villager, dt: number, buildings: BuildingManager) {
    const farm = v.siteId ? buildings.atSite(v.siteId) : buildings.operational("farm")[0];
    if (!farm) {
      const idleX = WORLD.castleX - 58 + v.slotOffset * 2;
      if (this.moveToward(v, idleX, dt, 0.6)) v.state = "idle";
      else v.state = "move";
      return;
    }
    const rowX = farm.x + Math.sin(v.animTime * 0.6 + v.id) * 18;
    if (Math.abs(rowX - v.x) > 22) {
      this.moveToward(v, farm.x + v.slotOffset, dt);
      v.state = "move";
      return;
    }
    this.moveToward(v, rowX, dt, 0.45);
    v.state = "work";
    v.workTimer += dt;
    if (Math.floor((v.workTimer - dt) / 1.4) !== Math.floor(v.workTimer / 1.4)) this.onSound("farm");
    if (v.workTimer >= 4.4) {
      v.workTimer = 0;
      v.carry = { kind: "food", amount: ECONOMY.yields.farmFood[farm.level - 1] };
      v.state = "carry";
    }
  }

  private updateArcher(v: Villager, dt: number, danger: boolean, buildings: BuildingManager, enemies: Enemy[]) {
    const tower = v.siteId ? buildings.atSite(v.siteId) : undefined;
    const activeTower = tower && tower.kind === "archerTower" && tower.progress >= 1 && !tower.ruined ? tower : null;
    let postX = WORLD.castleX + (v.id % 2 ? 78 : -78) + v.slotOffset;
    let range = 175;
    let damage = 14;
    let elevatedY = 0;

    if (activeTower) {
      postX = activeTower.x + (v.slotOffset >= 0 ? 5 : -5);
      range = TOWER_RANGE[activeTower.level - 1];
      damage = TOWER_ARROW_DAMAGE[activeTower.level - 1];
      elevatedY = activeTower.level === 1 ? 36 : activeTower.level === 2 ? 46 : 54;
    } else {
      // Stand behind the outermost wall on the archer's side if one exists
      const side = v.id % 2 ? "east" : "west";
      const wall = buildings.wallsOn(side)[0];
      if (wall) postX = wall.x + (side === "east" ? -24 : 24) + v.slotOffset * 0.4;
    }

    if (this.moveToward(v, postX, dt, danger ? 1.2 : 0.95)) {
      v.yOffset = elevatedY;
      const target = this.findNearestEnemy(v.x, enemies, range);
      if (target) {
        v.facing = target.x >= v.x ? 1 : -1;
        v.state = "attack";
        v.alertTimer = 1.0;
        if (v.attackCooldown <= 0) {
          v.attackCooldown = activeTower ? Math.max(0.85, 1.35 - activeTower.level * 0.14) : 1.4;
          this.onArrow({ fromX: v.x + v.facing * 5, fromY: elevatedY + 18, target, damage });
          this.onSound("bow");
        }
      } else {
        v.state = "defend";
        v.facing = v.x >= WORLD.castleX ? 1 : -1;
        if (!danger) v.hp = Math.min(v.maxHp, v.hp + dt * 3);
      }
    } else {
      v.state = "move";
    }
  }

  private updateGuard(v: Villager, dt: number, danger: boolean, buildings: BuildingManager, enemies: Enemy[]) {
    const post = v.siteId ? buildings.atSite(v.siteId) : undefined;
    const activePost = post && post.kind === "guardPost" && post.progress >= 1 && !post.ruined ? post : null;
    const side = activePost ? activePost.side : v.id % 2 ? "east" : "west";
    const wall = buildings.wallsOn(side)[0];
    const anchorX = wall ? wall.x + (side === "east" ? -18 : 18) : activePost ? activePost.x : WORLD.castleX + (side === "east" ? 115 : -115);

    const engageRange = danger ? 160 : 120;
    const target = this.findNearestEnemy(v.x, enemies, engageRange) ?? this.findNearestEnemy(anchorX, enemies, 130);
    if (target) {
      v.alertTimer = 1.2;
      const dx = target.x - v.x;
      if (Math.abs(dx) <= 22) {
        v.facing = dx >= 0 ? 1 : -1;
        v.state = "attack";
        if (v.attackCooldown <= 0) {
          v.attackCooldown = 0.92;
          const bonus = activePost ? (activePost.level - 1) * 5 : 0;
          this.onGuardStrike(v, target, 14 + bonus);
          this.onSound("guardHit");
        }
      } else {
        // Stay close to wall if enemy is still outside intact wall, or engage directly when close
        const stopAt = wall && Math.sign(target.x - wall.x) === (side === "east" ? 1 : -1) && Math.abs(target.x - wall.x) > 26
          ? anchorX : target.x - Math.sign(dx) * 18;
        if (this.moveToward(v, stopAt, dt, 1.15)) v.state = "defend";
        else v.state = "move";
      }
      return;
    }

    // Patrol calmly around defensive position
    const span = danger ? 16 : 42;
    const patrolGoal = anchorX + v.patrolDir * span + v.slotOffset * 0.4;
    if (this.moveToward(v, patrolGoal, dt, danger ? 0.7 : 0.55)) {
      v.patrolDir = v.patrolDir === 1 ? -1 : 1;
      v.state = danger ? "defend" : "patrol";
    } else v.state = "patrol";
    if (!danger) v.hp = Math.min(v.maxHp, v.hp + dt * 5);
  }

  private findNearestEnemy(x: number, enemies: Enemy[], maxRange: number): Enemy | null {
    let best: Enemy | null = null;
    let dist = maxRange;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = Math.abs(e.x - x);
      if (d < dist) {
        dist = d;
        best = e;
      }
    }
    return best;
  }

  restore(saved?: VillagerSave[]) {
    if (!Array.isArray(saved) || saved.length === 0) {
      this.seedPioneers();
      return;
    }
    this.list.length = 0;
    this.nextId = 1;
    for (const item of saved) {
      if (!item || !(item.role in ROLES)) continue;
      const x = typeof item.x === "number" && Number.isFinite(item.x) ? item.x : WORLD.castleX;
      const siteId = typeof item.siteId === "string" ? item.siteId : null;
      const id = typeof item.id === "number" && Number.isInteger(item.id) && item.id > 0 ? item.id : undefined;
      this.spawn(item.role, x, siteId, id);
    }
    if (this.list.length === 0) this.seedPioneers();
  }

  snapshot(): VillagerSave[] {
    return this.list.map(v => ({ id: v.id, role: v.role, siteId: v.siteId, x: Math.round(v.x) }));
  }
}
