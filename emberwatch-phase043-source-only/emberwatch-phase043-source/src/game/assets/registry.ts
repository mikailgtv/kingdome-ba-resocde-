/**
 * Central asset catalogue. Every entry is a self-contained painter, so any one of
 * them can be swapped for a hand-drawn sprite sheet without touching the renderer.
 */
import { WORLD } from "../config";
import { context, createSurface, type Surface } from "../core/surface";
import { CASTLE_PAINTERS } from "./settlement";
import { paintCoin, paintChest } from "./treasure";
import { paintTarget, paintCrate } from "./practice";
import { paintWave } from "./wave";
import { paintFish } from "../environment/Fish";
import { paintBirds } from "../environment/Birds";
import { makeGlow } from "../lighting/lighting";
import { paintKnightSheet } from "../character/CharacterSprites";
import { paintAllBuildings } from "./buildings";
import { paintVillagerAtlas } from "./villagers";
import { paintEnemyAtlas } from "./enemies";
import { paintRiftGlows, paintRiftSprites } from "./rifts";
import { paintCloud, paintFogBank, paintMoon } from "./sky";
import { FORESTS, paintForestBand } from "./forest";
import { paintRange, RANGES } from "./mountains";
import { rgb } from "../core/pixel";
import { paintTerrain } from "./terrain";
import { paintTree, type TreeSpec } from "./trees";
import { paintPlant, paintRock, type PlantKind } from "./vegetation";

const tree = (spec: TreeSpec): Surface => paintTree(spec).toSurface();

/** Darkened copy used for foreground silhouettes. */
function shaded(src: Surface, colour: string, amount: number): Surface {
  const s = createSurface(src.width, src.height);
  const ctx = context(s);
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.globalAlpha = amount;
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, s.width, s.height);
  return s;
}

export function buildAssets() {
  const plants = (kind: PlantKind, n: number, shade = 0) =>
    Array.from({ length: n }, (_, i) => paintPlant(kind, WORLD.seed + i * 13 + kind.length, shade));

  return {
    clouds: [150, 110, 84, 190, 62, 128].map((w, i) => paintCloud(400 + i * 7, w)),
    mountains: { far: paintRange(RANGES.far), mid: paintRange(RANGES.mid), near: paintRange(RANGES.near) },
    forests: {
      far: paintForestBand(FORESTS.far),
      mid: paintForestBand(FORESTS.mid),
      near: paintForestBand(FORESTS.near),
    },
    trees: [
      tree({ shape: "oak", leaf: "oak", height: 118, seed: 1 }),
      tree({ shape: "pine", leaf: "pine", height: 126, seed: 2 }),
      tree({ shape: "oak", leaf: "olive", height: 92, seed: 3 }),
      tree({ shape: "pine", leaf: "pine", height: 96, seed: 4 }),
      tree({ shape: "oak", leaf: "autumn", height: 82, seed: 5 }),
      tree({ shape: "cypress", leaf: "pine", height: 92, seed: 6 }),
    ],
    bushes: [
      tree({ shape: "bush", leaf: "oak", height: 18, seed: 11, haze: rgb("#7ea19c"), hazeAmount: 0.06 }),
      tree({ shape: "bush", leaf: "olive", height: 14, seed: 12 }),
      tree({ shape: "bush", leaf: "pine", height: 24, seed: 13 }),
    ],
    foregroundTrees: [
      shaded(tree({ shape: "oak", leaf: "oak", height: 196, seed: 41 }), "#0b1a26", 0.45),
      shaded(tree({ shape: "pine", leaf: "pine", height: 214, seed: 42 }), "#0b1a26", 0.42),
    ],
    fog: [paintFogBank(910, 46), paintFogBank(935, 34)],
    moon: paintMoon(),
    fish: paintFish(),
    birds: paintBirds(),
    knight: paintKnightSheet(),
    castles: CASTLE_PAINTERS.map(paint => paint()),
    ...paintAllBuildings(),
    villagers: paintVillagerAtlas(),
    enemies: paintEnemyAtlas(),
    riftSprites: paintRiftSprites(),
    riftGlows: paintRiftGlows(),
    coins: Array.from({ length: 8 }, (_, i) => paintCoin(i)),
    chests: [paintChest(false), paintChest(true)],
    goldGlow: makeGlow(14, "#ffb325", 0.66),
    target: paintTarget(),
    crates: [paintCrate(false), paintCrate(true)],
    wave: Array.from({ length: 10 }, (_, i) => paintWave(i)),
    waveGlow: makeGlow(33, "#62d8ff", 0.85),
    terrain: paintTerrain(),
    grass: plants("grass", 4),
    tall: plants("tall", 3),
    flowers: plants("flower", 4),
    ferns: plants("fern", 2),
    reeds: plants("reed", 3, 0.3),
    rocks: [8, 12, 17].map((w, i) => paintRock(70 + i, w)),
    waterRocks: [22, 36].map((w, i) => paintRock(90 + i, w, 0.3)),
  };
}
export type Assets = ReturnType<typeof buildAssets>;
