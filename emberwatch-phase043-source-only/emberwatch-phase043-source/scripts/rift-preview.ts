/** Dev tool: renders demon sheets, rift lifecycle states and staged invasion scenes to PNG. */
import { mkdirSync, writeFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { context, createSurface, setSurfaceFactory, type Surface } from "../src/game/core/surface";
import { Knight } from "../src/game/character/Knight";
import { DynamicLighting } from "../src/game/lighting/DynamicLighting";
import { Renderer } from "../src/game/render/Renderer";
import { BuildingManager } from "../src/game/buildings/BuildingManager";
import { ResourceStore } from "../src/game/economy/Resources";
import { CastleProgression } from "../src/game/progression/CastleProgression";
import { VillagerManager } from "../src/game/villagers/VillagerManager";
import { EnemyManager } from "../src/game/enemies/EnemyManager";
import { DefenseSystem } from "../src/game/defense/DefenseSystem";
import { ENEMY_FRAMES } from "../src/game/assets/enemies";
import { paintEnemyAtlas } from "../src/game/assets/enemies";
import { paintRiftSprites } from "../src/game/assets/rifts";
import { RIFT_LAYOUT } from "../src/game/enemies/EnemyConfig";
import { DayNightCycle } from "../src/game/time/DayNightCycle";
import { WORLD } from "../src/game/config";

const OUT = process.argv[2] ?? "preview";
mkdirSync(OUT, { recursive: true });
setSurfaceFactory((w, h) => createCanvas(w, h) as unknown as HTMLCanvasElement);

const save = (name: string, src: Surface, scale: number, h = src.height, w = src.width, backdrop = "#5f7d68") => {
  const out = createSurface(w * scale, h * scale);
  const ctx = context(out);
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(src, 0, 0, w, h, 0, 0, w * scale, h * scale);
  writeFileSync(`${OUT}/${name}.png`, (out as unknown as { toBuffer(t: string): Buffer }).toBuffer("image/png"));
};

// ── demon sheets: march / attack / emerge / die for each kind ──
const atlas = paintEnemyAtlas();
for (const kind of ["imp", "raider", "brute"] as const) {
  const frame = ENEMY_FRAMES[kind];
  const clips = ["march", "attack", "emerge", "die"] as const;
  const sheet = createSurface(frame.w * 4 * 2 + 12, frame.h * clips.length + 8);
  const ctx = context(sheet);
  clips.forEach((clip, row) => {
    atlas[kind][clip].forEach((cel, f) => {
      ctx.drawImage(cel.right, 4 + f * (frame.w + 2), 4 + row * (frame.h + 2));
      ctx.drawImage(cel.emissiveRight, 6 + frame.w * 4 + f * (frame.w + 2), 4 + row * (frame.h + 2));
    });
  });
  save(`demon-${kind}`, sheet, 3);
}

// ── rift sprites: dormant / open / lava / mouth for each size ──
const riftSprites = paintRiftSprites();
for (const size of ["small", "medium", "large"] as const) {
  const s = riftSprites[size];
  const sheet = createSurface(s.width * 5 + 20, s.height + 10);
  const ctx = context(sheet);
  [s.dormant, s.open, s.lava[0], s.lava[1], s.mouth].forEach((src, i) => {
    ctx.drawImage(src, 4 + i * (s.width + 3), 5);
  });
  save(`rift-${size}`, sheet, 4, s.height + 10, s.width * 5 + 20, "#241a1e");
}

// ── staged scenes across the rift lifecycle ──
const renderer = new Renderer();
const kingdom = new CastleProgression();
kingdom.addCoins(400);
const resources = new ResourceStore(kingdom);
resources.deposit("wood", 90);
resources.deposit("stone", 90);
const buildings = new BuildingManager();
const villagers = new VillagerManager();
const enemies = new EnemyManager();
const defense = new DefenseSystem();
const knight = new Knight();
const pay = (cost: Parameters<ResourceStore["spend"]>[0]) => resources.spend(cost);
const payCoins = (cost: { coins?: number }) => kingdom.spendCoins(cost.coins ?? 0);

buildings.build("wall_w", "wall", pay);
buildings.build("wall_e", "wall", pay);
buildings.build("tower_w", "archerTower", pay);
buildings.build("tower_e", "archerTower", pay);
buildings.build("farm_w", "farm", pay);
buildings.build("quarry_w", "quarry", pay);
buildings.build("lumber_e", "lumber", pay);
buildings.build("inner_w", "storage", pay);
buildings.build("inner_e", "workshop", pay);
buildings.build("guard_e", "guardPost", pay);
for (let i = 0; i < 60 * 40; i++) buildings.update(1 / 60);
villagers.recruit("farmer", 20, payCoins, buildings);
villagers.recruit("lumberjack", 20, payCoins, buildings);
villagers.recruit("archer", 20, payCoins, buildings);
villagers.recruit("archer", 20, payCoins, buildings);
villagers.recruit("guard", 20, payCoins, buildings);
villagers.recruit("guard", 20, payCoins, buildings);
knight.stats.upgrade("sword", buildings.workshopLevel, pay);
knight.stats.upgrade("armor", buildings.workshopLevel, pay);
enemies.day = 5;
enemies.lastRaidDay = 4;

const light = new DynamicLighting();
const cycle = new DayNightCycle();
const view = createSurface(640, 360);

function stage(name: string, hour: number, camX: number, prepare?: () => void) {
  cycle.hour = hour;
  for (let i = 0; i < 70; i++) light.update(cycle);
  for (let i = 0; i < 420; i++) {
    villagers.update(1 / 60, hour, enemies.active, buildings, resources, enemies.list);
    enemies.update(1 / 60, hour, kingdom.level, knight.x, false, buildings, villagers);
    defense.update(1 / 60, enemies);
    buildings.update(1 / 60);
  }
  prepare?.();
  renderer.render(view, {
    camX, t: 4.2, hour, light, knight, kingdom, marker: null,
    buildings, villagers, enemies, defense, rifts: enemies.rifts, selectedSiteId: null, birdScatter: 1,
  });
  save(name, view, 2);
}

const westRift = RIFT_LAYOUT[2].x; // medium west rift
const eastRift = RIFT_LAYOUT[4].x; // large east rift

stage("scene-dormant", 12.5, westRift);
stage("scene-awakening", 17.6, westRift);
stage("scene-opening", 18.9, westRift);
stage("scene-active", 22.5, eastRift);
stage("scene-emerging-imp", 22.5, westRift, () => {
  enemies.rifts.designate([RIFT_LAYOUT[2].id]);
  enemies.startInvasion(kingdom.level);
  enemies.list.length = 0;
  enemies.spawnQueue.length = 0;
  enemies.spawnQueue.push({ kind: "imp", riftId: RIFT_LAYOUT[2].id, delay: 0.01, index: 0 });
  enemies.update(1 / 60, 22.5, kingdom.level, knight.x, false, buildings, villagers);
  enemies.update(0.35, 22.5, kingdom.level, knight.x, false, buildings, villagers);
});
stage("scene-emerging-raider", 22.6, westRift, () => {
  enemies.list.length = 0;
  enemies.spawnQueue.length = 0;
  enemies.spawnQueue.push({ kind: "raider", riftId: RIFT_LAYOUT[2].id, delay: 0.01, index: 0 });
  enemies.update(1 / 60, 22.6, kingdom.level, knight.x, false, buildings, villagers);
  enemies.update(0.75, 22.6, kingdom.level, knight.x, false, buildings, villagers);
});
stage("scene-emerging-brute", 22.7, eastRift, () => {
  enemies.list.length = 0;
  enemies.spawnQueue.length = 0;
  enemies.spawnQueue.push({ kind: "brute", riftId: RIFT_LAYOUT[4].id, delay: 0.01, index: 0 });
  enemies.update(1 / 60, 22.7, kingdom.level, knight.x, false, buildings, villagers);
  enemies.update(1.05, 22.7, kingdom.level, knight.x, false, buildings, villagers);
});
stage("scene-multiple-rifts", 23.2, 900, () => {
  enemies.list.length = 0;
  enemies.spawnQueue.length = 0;
  enemies.rifts.designate([RIFT_LAYOUT[0].id, RIFT_LAYOUT[1].id, RIFT_LAYOUT[2].id]);
  for (const [i, rift] of [RIFT_LAYOUT[0], RIFT_LAYOUT[1], RIFT_LAYOUT[2]].entries()) {
    for (const kind of ["imp", "raider"] as const) {
      enemies.list.push({
        id: 900 + i * 2 + (kind === "imp" ? 0 : 1), kind,
        x: rift.x + (kind === "imp" ? -18 : 22), vx: 0,
        facing: 1, side: rift.side, riftId: rift.id,
        hp: 40, maxHp: 40, state: "march", dead: false, deathAge: 0, hitFlash: 0,
        attackTimer: 1, staggerTimer: 0, animTime: i, emergeAge: 99, landingAge: 1, stepTimer: 0, growlTimer: 9,
      });
    }
  }
});
stage("scene-knight-combat", 23.4, 700, () => {
  enemies.list.length = 0;
  enemies.spawnQueue.length = 0;
  const foe = { kind: "brute" as const };
  void foe;
  enemies.list.push({
    id: 901, kind: "raider", x: 640, vx: 0, facing: 1, side: "west", riftId: RIFT_LAYOUT[2].id,
    hp: 30, maxHp: 84, state: "march", dead: false, deathAge: 0, hitFlash: 0.2,
    attackTimer: 0.6, staggerTimer: 0, animTime: 0.4, emergeAge: 99, landingAge: 1, stepTimer: 0, growlTimer: 9,
  });
  enemies.list.push({
    id: 902, kind: "imp", x: 596, vx: 0, facing: 1, side: "west", riftId: RIFT_LAYOUT[2].id,
    hp: 12, maxHp: 34, state: "attack", dead: false, deathAge: 0, hitFlash: 0,
    attackTimer: 0.2, staggerTimer: 0, animTime: 1.1, emergeAge: 99, landingAge: 1, stepTimer: 0, growlTimer: 9,
  });
  knight.controller.x = 690;
  knight.controller.facing = -1;
  knight.combat.action = "royal";
  knight.combat.elapsed = 0.62;
  knight.combat.direction = -1;
});
stage("scene-castle-siege", 23.8, WORLD.castleX, () => {
  enemies.list.length = 0;
  enemies.spawnQueue.length = 0;
  const wall = buildings.atSite("wall_e");
  enemies.list.push({
    id: 910, kind: "brute", x: WORLD.castleX + 1130, vx: 0, facing: -1, side: "east", riftId: RIFT_LAYOUT[4].id,
    hp: 210, maxHp: 215, state: "attack", dead: false, deathAge: 0, hitFlash: 0,
    attackTimer: 0.4, staggerTimer: 0, animTime: 0.2, emergeAge: 99, landingAge: 1, stepTimer: 0, growlTimer: 9,
  });
  enemies.list.push({
    id: 911, kind: "raider", x: WORLD.castleX + 1190, vx: 0, facing: -1, side: "east", riftId: RIFT_LAYOUT[4].id,
    hp: 70, maxHp: 84, state: "march", dead: false, deathAge: 0, hitFlash: 0,
    attackTimer: 0.9, staggerTimer: 0, animTime: 0.8, emergeAge: 99, landingAge: 1, stepTimer: 0, growlTimer: 9,
  });
  enemies.list.push({
    id: 912, kind: "imp", x: WORLD.castleX + 1150, vx: 0, facing: -1, side: "east", riftId: RIFT_LAYOUT[4].id,
    hp: 34, maxHp: 34, state: "march", dead: false, deathAge: 0, hitFlash: 0,
    attackTimer: 0.5, staggerTimer: 0, animTime: 1.4, emergeAge: 99, landingAge: 1, stepTimer: 0, growlTimer: 9,
  });
  if (wall) buildings.damage(wall, 60);
  knight.controller.x = WORLD.castleX + 1090;
  knight.controller.facing = 1;
});
stage("scene-closing", 5.6, eastRift, () => {
  enemies.list.length = 0;
  enemies.spawnQueue.length = 0;
});
console.log("Staged rift previews written to", OUT);
