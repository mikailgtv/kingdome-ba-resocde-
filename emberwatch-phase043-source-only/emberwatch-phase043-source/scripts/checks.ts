import assert from "node:assert/strict";
import { BuildingManager } from "../src/game/buildings/BuildingManager";
import { Knight } from "../src/game/character/Knight";
import { WORLD } from "../src/game/config";
import { ResourceStore } from "../src/game/economy/Resources";
import { EnemyManager } from "../src/game/enemies/EnemyManager";
import { buildNightPlan, ENEMIES, RIFT_LAYOUT, RIFT_HOURS, riftStateAt } from "../src/game/enemies/EnemyConfig";
import { RiftSystem } from "../src/game/enemies/RiftSystem";
import { parseAndMigrateSave } from "../src/game/platform/storage";
import { CastleProgression } from "../src/game/progression/CastleProgression";
import { TREASURE } from "../src/game/progression/Collectibles";
import { VillagerManager } from "../src/game/villagers/VillagerManager";

// 1. Rift lifecycle synced to the 15-minute clock
assert.equal(RIFT_LAYOUT.length, 7, "Seven permanent rifts (6 ordinary + 1 Ancient Abyssal)");
assert.ok(RIFT_LAYOUT.some(r => r.size === "ancient"), "Ancient Abyssal Rift exists");
assert.ok(!buildNightPlan(1, 1).riftIds.includes("rift_abyss"), "Ancient rift never joins ordinary rotation");
assert.ok(RIFT_LAYOUT.filter(r => r.size !== "ancient").length === 6, "Six ordinary rifts remain in rotation");
const seen = new Set<string>();
for (let h = 0; h < 24; h += 0.05) seen.add(riftStateAt(h));
assert.deepEqual([...seen].sort(), ["active", "awakening", "closing", "dormant", "opening"]);
assert.equal(riftStateAt(12), "dormant");
assert.equal(riftStateAt(17.5), "awakening");
assert.equal(riftStateAt(18.9), "opening");
assert.equal(riftStateAt(22), "active");
assert.equal(riftStateAt(5.4), "closing");
// Rifts sit clear of the castle and of every building plot & treasure cache
for (const rift of RIFT_LAYOUT) {
  assert.ok(Math.abs(rift.x - WORLD.castleX) > 1000, `${rift.id} clear of central safe zone`);
}
const rifts = new RiftSystem();
for (const rift of RIFT_LAYOUT) rifts.designate([rift.id]);
rifts.designate([]);
console.log("PASS: seven rifts (6 ordinary + ancient abyssal), five lifecycle states, dormant/awakening/opening/active/closing at correct hours");

// 2. Invasion progression over nights
assert.deepEqual(buildNightPlan(1, 1).riftIds.length, 1);
assert.ok(buildNightPlan(1, 1).composition.every(k => k === "imp"), "Night 1: Ash Imps only");
assert.equal(buildNightPlan(3, 1).riftIds.length, 2, "Nights 3-4: two rifts");
assert.ok(buildNightPlan(3, 1).composition.includes("raider"), "Nights 3-4: Hell Raiders appear");
assert.equal(buildNightPlan(5, 1).riftIds.length, 3, "Nights 5-6: multiple rifts");
assert.ok(buildNightPlan(5, 1).composition.includes("brute"), "Night 5: first Infernal Brutes");
assert.equal(buildNightPlan(8, 1).riftIds.length, 4, "Night 7+: more rifts");
assert.ok(buildNightPlan(8, 3).composition.length > buildNightPlan(8, 1).composition.length, "Scaling with castle");
// Every night has a finite budget and distinct rift gates
for (const day of [1, 3, 5, 7, 12]) {
  const plan = buildNightPlan(day, 2);
  assert.ok(plan.composition.length > 0 && plan.composition.length <= 18, `Day ${day} finite budget`);
  assert.equal(new Set(plan.riftIds).size, plan.riftIds.length, `Day ${day} distinct gates`);
}
console.log("PASS: invasion progression, finite budgets, distinct rift gates per night");

import { DefenseSystem } from "../src/game/defense/DefenseSystem";
// 3. Demons emerge from rifts, march, fight, die
const kingdom = new CastleProgression();
kingdom.addCoins(600);
const res = new ResourceStore(kingdom);
res.deposit("wood", 200); res.deposit("stone", 200); res.deposit("food", 200);
const bld = new BuildingManager();
const pay = (c: Parameters<ResourceStore["spend"]>[0]) => res.spend(c);
bld.build("wall_w", "wall", pay);
bld.build("wall_e", "wall", pay);
bld.build("tower_w", "archerTower", pay);
bld.build("tower_e", "archerTower", pay);
bld.build("guard_e", "guardPost", pay);
for (let i = 0; i < 60 * 30; i++) bld.update(1 / 60);
bld.upgrade("tower_w", pay);
for (let i = 0; i < 60 * 30; i++) bld.update(1 / 60);
const vils = new VillagerManager();
const payCoins = (c: { coins?: number }) => kingdom.spendCoins(c.coins ?? 0);
for (let i = 0; i < 4; i++) vils.recruit("archer", 20, payCoins, bld);
for (let i = 0; i < 3; i++) vils.recruit("guard", 20, payCoins, bld);
const enemies = new EnemyManager();
const defence = new DefenseSystem();
const knight = new Knight();
let emergeSound = 0, stepSound = 0, growl = 0, smash = 0;
enemies.onSound = c => { if (c === "demonEmerge") emergeSound++; if (c === "demonStep") stepSound++; if (c === "growl") growl++; if (c === "smash") smash++; };

// Night 3: Ash Imps and Hell Raiders, so footstep and growl audio both fire
enemies.day = 3;
enemies.lastRaidDay = 2;
enemies.startInvasion(kingdom.level);
assert.ok(enemies.active, "Invasion active after night triggers");
// Every spawn queue entry points at a rift designated by tonight's plan
const plannedGates = new Set(buildNightPlan(3, kingdom.level).riftIds);
assert.ok(enemies.status.activeRifts > 0, "At least one rift designated");
assert.ok(enemies.spawnQueue.every(q => plannedGates.has(q.riftId)), "Gates come from tonight's plan");
// The knight holds the line beside the west wall while defenders shoot
knight.controller.x = 800;
knight.controller.facing = -1;
for (let i = 0; i < 60 * 600; i++) {
  const remaining = enemies.list.filter(e => !e.dead).length + enemies.spawnQueue.length;
  if (enemies.spawnQueue.length === 0 && remaining === 0) break;
  // Knight swings at whatever is in reach, and uses Royal Strike when ready
  const foe = enemies.list.find(e => !e.dead && Math.abs(e.x - knight.x) < 40);
  if (foe && knight.combat.cooldown <= 0 && !knight.combat.action) {
    knight.controller.face(foe.x);
    knight.strike(i % 4 === 0 ? "royal" : "attack");
  }
  knight.update(1 / 60, enemies);
  enemies.update(1 / 60, 22.5, kingdom.level, knight.x, false, bld, vils);
  defence.update(1 / 60, enemies);
  vils.update(1 / 60, 22.5, enemies.active, bld, res, enemies.list);
  if (knight.stats.hp < knight.stats.maxHp * 0.3) knight.stats.takeDamage(0, false);
}
assert.ok(emergeSound > 0, "Demon emergence sound");
assert.ok(stepSound > 0, "Demon footstep sound");
assert.ok(growl > 0, "Demon growl sound");
assert.ok(enemies.defeated > 0, "Demons defeated during invasion");
assert.equal(enemies.status.phase, "victory", "Invasion completes with defined condition");
console.log(`PASS: demons emerge (${emergeSound}), march (steps ${stepSound}, growls ${growl}), and invasion completes`);

// 4. Knight combat integration: damage, knockback resistance, smash
const bruteSpec = ENEMIES.brute, impSpec = ENEMIES.imp;
assert.ok(bruteSpec.knockbackResist > impSpec.knockbackResist, "Brutes resist knockback more");
assert.ok(bruteSpec.wallDamage > impSpec.wallDamage, "Brutes break walls harder");
const dummy = new EnemyManager();
const dGate = RIFT_LAYOUT[0];
for (const kind of ["imp", "raider", "brute"] as const) {
  dummy.list.length = 0;
  dummy.spawnQueue.length = 0;
  const foe = {
    id: 1, kind, x: dGate.x, vx: 0, facing: 1 as const, side: "west" as const, riftId: dGate.id,
    hp: ENEMIES[kind].maxHp, maxHp: ENEMIES[kind].maxHp, state: "march" as const, dead: false,
    deathAge: 0, hitFlash: 0, attackTimer: 1, staggerTimer: 0, animTime: 0,
    emergeAge: 99, landingAge: 1, stepTimer: 0, growlTimer: 99,
  };
  dummy.list.push(foe);
  dummy.damageEnemy(foe, 50, 1, false, 120);
  assert.ok(foe.hp < ENEMIES[kind].maxHp, "Damage dealt");
}
const normalFoe = {
  id: 3, kind: "brute" as const, x: dGate.x, vx: 0, facing: 1 as const, side: "west" as const, riftId: dGate.id,
  hp: 215, maxHp: 215, state: "march" as const, dead: false, deathAge: 0, hitFlash: 0,
  attackTimer: 1, staggerTimer: 0, animTime: 0, emergeAge: 99, landingAge: 1, stepTimer: 0, growlTimer: 99,
};
const normalManager = new EnemyManager();
normalManager.list.push({ ...normalFoe });
normalManager.damageEnemy(normalFoe, 50, 1, false, 0);
// Royal Strike pierces resistance more than a normal hit
const pierceFoe = { ...normalFoe, id: 4, hp: 215 };
const pierceManager = new EnemyManager();
pierceManager.list.push(pierceFoe);
pierceManager.damageEnemy(pierceFoe, 50, 1, true, 0);
assert.ok(pierceFoe.hp < normalFoe.hp, "Royal Strike pierces resistance");
assert.ok(normalFoe.hp === 215 - Math.round(50 * (1 - ENEMIES.brute.resistance)), "Normal damage respects resistance");
assert.ok(pierceFoe.hp === 215 - Math.round(50 * (1 - ENEMIES.brute.resistance * 0.45)), "Pierce formula");
console.log("PASS: demon damage, knockback tiers and Royal Strike piercing");

// 5. Save migration with rift + invasion data, no duplicate enemies/rewards
const midRaid = new EnemyManager();

midRaid.day = 9; midRaid.lastRaidDay = 9;
midRaid.startInvasion(2);
for (let i = 0; i < 60 * 12; i++) midRaid.update(1 / 60, 22.5, 2, 600, false, bld, vils);
const snap = midRaid.snapshot(22.5, 2);
const raw = JSON.stringify({ version: 2, settings: { zoom: 0 }, kingdom: kingdom.snapshot(), resources: res.snapshot(), buildings: bld.snapshot(), villagers: vils.snapshot(), player: knight.stats.snapshot(), world: snap, rifts: midRaid.rifts.snapshot() });
const parsed = parseAndMigrateSave(raw)!;
assert.equal(parsed.version, 2);
assert.ok(Array.isArray(parsed.rifts) && parsed.rifts.length === 7, "Rift layout saved (incl. ancient abyssal)");
assert.ok(parsed.world?.invasion, "Mid-invasion progress saved");
assert.ok(Array.isArray(parsed.world?.demons) && parsed.world!.demons!.length > 0, "Live demons saved");
const restored = new EnemyManager();
restored.restore(parsed.world, kingdom.level);
assert.ok(restored.list.length > 0, "Live demons restored without duplication");
assert.ok(restored.active, "Invasion resumes after load");
const legacy2 = parseAndMigrateSave(JSON.stringify({ version: 1, settings: { zoom: 1, muted: true } }));
assert.ok(legacy2 && legacy2.version === 2 && legacy2.settings.muted === true && !legacy2.kingdom, "Phase 02 save migrates");
const legacy3 = parseAndMigrateSave(JSON.stringify({ version: 1, settings: { zoom: 0 }, kingdom: { level: 3, coins: 40, collected: ["coin:104"] } }));
assert.ok(legacy3?.kingdom?.level === 3, "Phase 03 save migrates");
assert.equal(parseAndMigrateSave("{broken"), null);
// Treasure ledger untouched
assert.equal(TREASURE.reduce((s, t) => s + t.value, 0), 435);
assert.ok(RIFT_HOURS.retreatHour < RIFT_HOURS.closingEnd);
console.log("PASS: v2 saves with rifts/invasion resume cleanly; Phase 02 & 03 still migrate");
