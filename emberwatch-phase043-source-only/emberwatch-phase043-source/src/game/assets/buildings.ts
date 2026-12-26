import { clamp, hash2 } from "../core/math";
import { PixelBuffer, rgb } from "../core/pixel";
import type { Surface } from "../core/surface";
import type { Point } from "./castle";
import { CRIMSON, GLOW, GOLD, GRASS, LEAF_RAMPS, ROCK, ROOF, SOIL, STONE, WOOD } from "./palette";
import type { BuildingKind } from "../buildings/BuildingConfig";

export interface BuildingSprite {
  surface: Surface;
  emissive: Surface;
  width: number;
  height: number;
  torches: Point[];
  flags: (Point & { length: number; size: number })[];
  chimneys: Point[];
}

const INK = rgb("#1b1523");
const WHEAT = ["#8e6022", "#c88d2c", "#eebc45", "#ffe784"].map(c => rgb(c));

function finalize(
  b: PixelBuffer,
  torches: Point[] = [],
  flags: BuildingSprite["flags"] = [],
  chimneys: Point[] = [],
): BuildingSprite {
  const lamps = new PixelBuffer(b.w, b.h);
  const glowing = new Set(GLOW);
  b.data.forEach((c, i) => {
    if (glowing.has(c)) lamps.data[i] = c;
  });
  return { surface: b.toSurface(), emissive: lamps.toSurface(), width: b.w, height: b.h, torches, flags, chimneys };
}

function stoneRect(b: PixelBuffer, x: number, y: number, w: number, h: number, tone = 0) {
  b.rect(x - 1, y - 1, w + 2, h + 2, INK);
  for (let j = 0; j < h; j++) {
    const py = y + j;
    const row = Math.floor(py / 5);
    for (let i = 0; i < w; i++) {
      const px = x + i;
      const s = px + (row % 2) * 4;
      let v = 3 + tone + (i < 2 ? 1 : i > w - 3 ? -1 : 0);
      const n = hash2(Math.floor(s / 7), row, 19);
      if (n > 0.78) v++;
      else if (n < 0.2) v--;
      if (py % 5 === 4 || s % 7 === 0) v--;
      b.set(px, py, STONE[clamp(v, 0, 6)]);
    }
  }
}

function woodRect(b: PixelBuffer, x: number, y: number, w: number, h: number, vertical = false) {
  b.rect(x - 1, y - 1, w + 2, h + 2, INK);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const seam = vertical ? i % 5 === 0 : j % 4 === 0;
      let v = seam ? 1 : 2 + (hash2((x + i) >> 2, (y + j) >> 2, 7) > 0.62 ? 1 : 0);
      if (j === 0) v = Math.min(4, v + 1);
      if (i > w - 3) v = Math.max(1, v - 1);
      b.set(x + i, y + j, WOOD[clamp(v, 0, 4)]);
    }
  }
}

function gableRoof(b: PixelBuffer, cx: number, topY: number, halfW: number, h: number, slate: boolean) {
  const ramp = slate ? ROOF : [WOOD[0], WOOD[1], CRIMSON[1], WOOD[3], WOOD[4], GOLD[2]];
  for (let j = 0; j < h; j++) {
    const k = (j + 1) / h;
    const hw = Math.round(halfW * (0.14 + 0.86 * k));
    const py = topY + j;
    for (let i = -hw; i <= hw; i++) {
      const shade = i < -hw * 0.2 ? 4 : i < hw * 0.4 ? 3 : 2;
      const shingle = (py % 3 === 2 || (i + hw + (py >> 1) * 2) % 5 === 0) ? -1 : 0;
      b.set(cx + i, py, ramp[clamp(shade + shingle, 0, ramp.length - 1)]);
    }
    b.set(cx - hw - 1, py, INK);
    b.set(cx + hw + 1, py, INK);
  }
  b.rect(cx - halfW - 1, topY + h, halfW * 2 + 3, 2, INK);
  b.rect(cx - halfW, topY + h, halfW * 2 + 1, 1, ramp[1]);
}

function lantern(b: PixelBuffer, x: number, y: number, torches: Point[]) {
  b.rect(x - 1, y + 1, 3, 5, WOOD[1]);
  b.rect(x - 2, y, 5, 2, ROCK[1]);
  b.set(x, y - 1, GLOW[2]);
  torches.push({ x, y: y - 1 });
}

function litWindow(b: PixelBuffer, x: number, y: number, w: number, h: number) {
  b.rect(x - 1, y - 1, w + 2, h + 2, INK);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      b.set(x + i, y + j, GLOW[j > h * 0.5 ? 2 : 1]);
    }
  }
  if (w >= 4) b.rect(x + (w >> 1), y, 1, h, WOOD[1]);
}

function paintFarm(level: number): BuildingSprite {
  const b = new PixelBuffer(68, 42);
  const G = b.h;
  const torches: Point[] = [];
  // Tilled soil bed
  for (let x = 3; x < 65; x++) {
    for (let y = G - 7; y < G; y++) {
      b.set(x, y, SOIL[(x + y) % 4 === 0 ? 1 : 2 + (y === G - 7 ? 1 : 0)]);
    }
  }
  // Wooden fence posts & rails
  for (const fx of [5, 22, 44, 62]) woodRect(b, fx, G - 15, 3, 14, true);
  woodRect(b, 5, G - 12, 59, 2);
  woodRect(b, 5, G - 8, 59, 2);
  // Wheat stalks (denser and taller with level)
  const rows = level === 1 ? 14 : level === 2 ? 22 : 28;
  for (let i = 0; i < rows; i++) {
    const wx = 8 + Math.floor((i * 51) / rows);
    const h = 9 + (i % 4) + level * 2;
    for (let j = 0; j < h; j++) {
      const sway = j > h - 4 ? 1 : 0;
      b.set(wx + sway, G - 6 - j, j < 4 ? GRASS[3] : WHEAT[j > h - 3 ? 3 : j > h - 5 ? 2 : 1]);
    }
    b.set(wx + 1, G - 6 - h, WHEAT[3]);
    b.set(wx + 2, G - 5 - h, WHEAT[2]);
  }
  if (level === 1) {
    // Rustic scarecrow
    woodRect(b, 33, G - 26, 2, 20, true);
    woodRect(b, 26, G - 20, 16, 2);
    b.rect(30, G - 22, 8, 7, CRIMSON[1]);
    b.disc(34, G - 25, 3, WHEAT[2]);
    b.rect(30, G - 28, 9, 2, WOOD[3]);
  } else {
    // Farm shed / granary overhang on left side
    if (level >= 3) stoneRect(b, 7, G - 25, 22, 24);
    else woodRect(b, 7, G - 23, 20, 22, true);
    gableRoof(b, 17, G - 35, 14, 12, level >= 3);
    litWindow(b, 14, G - 18, 5, 6);
    lantern(b, 29, G - 18, torches);
    // Hay bale pile
    b.rect(45, G - 13, 14, 8, WHEAT[1]);
    b.rect(46, G - 13, 12, 2, WHEAT[3]);
    b.rect(48, G - 18, 9, 6, WHEAT[2]);
    b.rect(49, G - 18, 7, 2, WHEAT[3]);
  }
  return finalize(b, torches);
}

function paintLumber(level: number): BuildingSprite {
  const b = new PixelBuffer(62, 50);
  const G = b.h;
  const torches: Point[] = [];
  // Timber shed
  if (level >= 3) stoneRect(b, 8, G - 22, 30, 21, -1);
  woodRect(b, 8, G - 26, 28, 25, true);
  gableRoof(b, 22, G - 39, 18, 13, level >= 2);
  // Open front bay + lantern
  b.rect(14, G - 18, 14, 17, WOOD[0]);
  b.rect(15, G - 17, 12, 15, WOOD[1]);
  litWindow(b, 16, G - 15, 5, 6);
  lantern(b, 35, G - 20, torches);
  // Stacked logs on right
  const stacks = level === 1 ? 2 : level === 2 ? 3 : 4;
  for (let r = 0; r < stacks; r++) {
    for (let c = 0; c < stacks - r + 1; c++) {
      const lx = 39 + c * 5 + r * 2;
      const ly = G - 4 - r * 4;
      b.disc(lx, ly, 2, WOOD[3]);
      b.set(lx, ly, GOLD[2]);
      b.set(lx - 2, ly, INK);
    }
  }
  // Chopping stump with axe
  woodRect(b, 48, G - 10, 8, 9, true);
  b.rect(48, G - 10, 8, 2, GOLD[2]);
  b.line(51, G - 17, 54, G - 10, WOOD[4]);
  b.rect(49, G - 16, 4, 3, STONE[5]);
  return finalize(b, torches);
}

function paintQuarry(level: number): BuildingSprite {
  const b = new PixelBuffer(64, 52);
  const G = b.h;
  const torches: Point[] = [];
  // Rock cliff mound
  for (let x = 5; x < 42; x++) {
    const h = Math.round(18 + Math.sin((x - 5) * 0.09) * 10 + (hash2(x, 3) - 0.5) * 4);
    for (let y = G - h; y < G; y++) {
      const v = y < G - h + 3 ? 4 : x < 20 ? 3 : 2;
      b.set(x, y, ROCK[clamp(v - (hash2(x >> 1, y >> 1) < 0.25 ? 1 : 0), 0, 4)]);
    }
  }
  // Timber hoist A-frame
  b.line(22, G - 36 - level * 3, 12, G - 1, WOOD[3], 3);
  b.line(22, G - 36 - level * 3, 34, G - 1, WOOD[2], 3);
  woodRect(b, 16, G - 36 - level * 3, 28, 3);
  b.line(38, G - 33 - level * 3, 38, G - 16, STONE[4]);
  // Cut dressed stone blocks on right
  const blocks = level + 2;
  for (let i = 0; i < blocks; i++) {
    const bx = 40 + (i % 2) * 10;
    const by = G - 8 - Math.floor(i / 2) * 7;
    stoneRect(b, bx, by, 9, 6, 1);
  }
  lantern(b, 22, G - 22, torches);
  return finalize(b, torches);
}

function paintArcherTower(level: number): BuildingSprite {
  const h = level === 1 ? 66 : level === 2 ? 78 : 90;
  const b = new PixelBuffer(44, h);
  const G = b.h;
  const cx = 22;
  const torches: Point[] = [];
  const flags: BuildingSprite["flags"] = [];
  const platY = G - (level === 1 ? 36 : level === 2 ? 46 : 54);

  if (level === 1) {
    // Braced timber legs + ladder
    woodRect(b, 10, platY, 4, G - platY - 1, true);
    woodRect(b, 30, platY, 4, G - platY - 1, true);
    b.line(13, G - 2, 31, platY + 6, WOOD[2], 2);
    b.line(31, G - 2, 13, platY + 6, WOOD[3], 2);
    for (let y = platY + 6; y < G - 2; y += 5) b.rect(19, y, 6, 1, WOOD[4]);
    woodRect(b, 6, platY - 5, 32, 7);
    for (let x = 7; x <= 35; x += 7) woodRect(b, x, platY - 10, 4, 6, true);
    lantern(b, 35, platY - 1, torches);
  } else {
    stoneRect(b, 9, platY, 26, G - platY - 1, level === 3 ? 1 : 0);
    // Doorway & slit
    b.rect(18, G - 15, 8, 14, WOOD[1]);
    b.rect(21, platY + 14, 2, 7, INK);
    // Crenellated fighting deck
    stoneRect(b, 5, platY - 7, 34, 8, 1);
    for (const mx of [5, 13, 21, 29, 35]) stoneRect(b, mx, platY - 12, 4, 5, 1);
    if (level >= 3) {
      // Royal crimson banner & roof canopy posts
      b.rect(18, platY + 4, 8, 14, CRIMSON[2]);
      b.rect(21, platY + 7, 2, 6, GOLD[2]);
      woodRect(b, 9, platY - 26, 2, 16, true);
      woodRect(b, 33, platY - 26, 2, 16, true);
      gableRoof(b, cx, platY - 35, 17, 10, true);
      b.rect(cx, platY - 43, 1, 8, WOOD[1]);
      flags.push({ x: cx + 1, y: platY - 42, length: 13, size: 7 });
    }
    lantern(b, 7, platY - 12, torches);
    lantern(b, 37, platY - 12, torches);
  }
  return finalize(b, torches, flags);
}

function paintGuardPost(level: number): BuildingSprite {
  const b = new PixelBuffer(58, 52);
  const G = b.h;
  const torches: Point[] = [];
  const flags: BuildingSprite["flags"] = [];
  if (level === 1) {
    // Crimson campaign tent & spear rack
    for (let j = 0; j < 26; j++) {
      const hw = Math.round(5 + j * 0.65);
      for (let i = -hw; i <= hw; i++) {
        const stripe = Math.abs(i) % 6 < 2 ? 3 : 2;
        b.set(24 + i, G - 28 + j, CRIMSON[i > hw * 0.4 ? 1 : stripe]);
      }
      b.set(24 - hw - 1, G - 28 + j, INK);
      b.set(24 + hw + 1, G - 28 + j, INK);
    }
    b.rect(20, G - 16, 8, 15, WOOD[0]);
    b.rect(24, G - 38, 1, 10, WOOD[1]);
    flags.push({ x: 25, y: G - 37, length: 12, size: 6 });
  } else {
    stoneRect(b, 8, G - 28, 34, 27, level === 3 ? 1 : 0);
    gableRoof(b, 25, G - 41, 20, 13, true);
    b.rect(19, G - 17, 11, 16, WOOD[1]);
    litWindow(b, 11, G - 22, 5, 6);
    litWindow(b, 33, G - 22, 5, 6);
    if (level >= 3) {
      b.rect(25, G - 50, 1, 9, WOOD[1]);
      flags.push({ x: 26, y: G - 49, length: 14, size: 7 });
    }
  }
  // Weapon & shield rack on right
  woodRect(b, 43, G - 18, 11, 17);
  for (const sx of [45, 48, 51]) {
    b.rect(sx, G - 26, 1, 22, WOOD[4]);
    b.rect(sx - 1, G - 28, 3, 3, STONE[6]);
  }
  b.disc(48, G - 10, 4, rgb("#26407f"));
  b.rect(47, G - 12, 2, 5, GOLD[2]);
  lantern(b, 7, G - 19, torches);
  return finalize(b, torches, flags);
}

function paintStorage(level: number): BuildingSprite {
  const b = new PixelBuffer(62, 52);
  const G = b.h;
  const torches: Point[] = [];
  if (level === 1) woodRect(b, 8, G - 28, 42, 27, true);
  else stoneRect(b, 7, G - 30, 44, 29, level === 3 ? 1 : 0);
  gableRoof(b, 29, G - 43 - (level - 1) * 2, 25, 14, level >= 2);
  // Wide double doors
  woodRect(b, 20, G - 20, 18, 19, true);
  b.rect(28, G - 20, 2, 19, INK);
  b.rect(22, G - 13, 14, 2, level >= 3 ? GOLD[2] : ROCK[2]);
  litWindow(b, 11, G - 23, 5, 5);
  litWindow(b, 42, G - 23, 5, 5);
  // Crates & grain sacks beside door
  woodRect(b, 46, G - 10, 9, 9);
  b.disc(11, G - 4, 4, WHEAT[2]);
  b.disc(16, G - 3, 3, WHEAT[1]);
  lantern(b, 53, G - 21, torches);
  return finalize(b, torches);
}

function paintWorkshop(level: number): BuildingSprite {
  const b = new PixelBuffer(64, 56);
  const G = b.h;
  const torches: Point[] = [];
  const chimneys: Point[] = [{ x: 15, y: G - 48 }];
  // Stone chimney flue
  stoneRect(b, 11, G - 47, 9, 46, -1);
  // Main smithy hall
  if (level === 1) woodRect(b, 18, G - 27, 34, 26, true);
  else stoneRect(b, 18, G - 29, 36, 28, level === 3 ? 1 : 0);
  gableRoof(b, 35, G - 41 - (level - 1) * 2, 22, 13, level >= 2);
  // Glowing forge hearth
  b.rect(23, G - 16, 13, 14, INK);
  for (let y = G - 14; y < G - 3; y++) {
    for (let x = 25; x < 34; x++) {
      b.set(x, y, GLOW[y > G - 8 ? 3 : y > G - 11 ? 2 : 0]);
    }
  }
  torches.push({ x: 29, y: G - 9 });
  // Anvil outside on right
  b.rect(47, G - 7, 10, 6, ROCK[1]);
  b.rect(45, G - 10, 14, 3, ROCK[3]);
  b.rect(46, G - 10, 11, 1, STONE[6]);
  if (level >= 2) litWindow(b, 41, G - 22, 6, 7);
  if (level >= 3) {
    b.rect(32, G - 31, 7, 5, GOLD[2]);
    b.rect(34, G - 33, 3, 2, GOLD[3]);
  }
  lantern(b, 55, G - 20, torches);
  return finalize(b, torches, [], chimneys);
}

function paintWall(level: number): BuildingSprite {
  const h = level === 1 ? 50 : level === 2 ? 58 : 66;
  const b = new PixelBuffer(34, h);
  const G = b.h;
  const torches: Point[] = [];
  const flags: BuildingSprite["flags"] = [];
  if (level === 1) {
    // Wooden palisade wall with sharp tips & iron bands
    for (let x = 5; x < 29; x += 5) {
      woodRect(b, x, G - 36, 4, 35, true);
      b.rect(x, G - 40, 4, 4, WOOD[4]);
      b.rect(x + 1, G - 42, 2, 2, GOLD[2]);
    }
    b.rect(4, G - 26, 26, 3, ROCK[1]);
    b.rect(4, G - 12, 26, 3, ROCK[1]);
    lantern(b, 17, G - 32, torches);
  } else if (level === 2) {
    // Stone rampart with crenellations & brazier
    stoneRect(b, 5, G - 42, 24, 41, 0);
    stoneRect(b, 3, G - 45, 28, 5, 1);
    for (const mx of [4, 12, 20, 26]) stoneRect(b, mx, G - 50, 4, 5, 1);
    b.rect(16, G - 30, 2, 8, INK);
    lantern(b, 17, G - 48, torches);
  } else {
    // Reinforced iron-bound royal wall
    stoneRect(b, 4, G - 50, 26, 49, 1);
    stoneRect(b, 2, G - 16, 30, 15, -1);
    stoneRect(b, 2, G - 53, 30, 6, 1);
    for (const mx of [3, 11, 19, 27]) stoneRect(b, mx, G - 59, 4, 6, 1);
    b.rect(13, G - 40, 8, 16, CRIMSON[2]);
    b.rect(16, G - 36, 2, 8, GOLD[2]);
    b.rect(4, G - 22, 26, 2, ROCK[3]);
    lantern(b, 8, G - 57, torches);
    lantern(b, 26, G - 57, torches);
    b.rect(17, G - 65, 1, 7, WOOD[1]);
    flags.push({ x: 18, y: G - 64, length: 12, size: 6 });
  }
  return finalize(b, torches, flags);
}

export function paintWallRuins(level: number): Surface {
  const b = new PixelBuffer(38, 20);
  const G = b.h;
  const ramp = level === 1 ? WOOD : STONE;
  for (let i = 0; i < 16; i++) {
    const x = 4 + ((i * 19) % 28);
    const r = 2 + (i % 3);
    b.disc(x, G - 3 - (i % 4), r, ramp[clamp(1 + (i % 3), 0, ramp.length - 1)]);
  }
  b.line(8, G - 2, 16, G - 13, WOOD[3], 2);
  b.line(28, G - 2, 21, G - 11, level === 1 ? WOOD[2] : STONE[4], 2);
  b.outline(INK);
  return b.toSurface();
}

export function paintPlotMarker(kind: BuildingKind): Surface {
  const b = new PixelBuffer(22, 24);
  const G = b.h;
  // Stake + little sign board
  woodRect(b, 9, G - 18, 4, 17, true);
  woodRect(b, 3, G - 21, 16, 10);
  const accent =
    kind === "wall" || kind === "archerTower" ? CRIMSON[2] :
    kind === "farm" ? GOLD[2] :
    kind === "lumber" ? LEAF_RAMPS.oak[4] :
    kind === "quarry" ? STONE[5] :
    kind === "workshop" ? GLOW[2] : GOLD[3];
  b.rect(7, G - 18, 8, 4, accent);
  b.set(10, G - 17, GOLD[3]);
  b.set(11, G - 16, GOLD[3]);
  return b.toSurface();
}

export function paintAllBuildings() {
  const kinds: BuildingKind[] = ["farm", "lumber", "quarry", "archerTower", "guardPost", "storage", "workshop", "wall"];
  const map = {} as Record<BuildingKind, BuildingSprite[]>;
  const markers = {} as Record<BuildingKind, Surface>;
  for (const k of kinds) {
    const painter =
      k === "farm" ? paintFarm :
      k === "lumber" ? paintLumber :
      k === "quarry" ? paintQuarry :
      k === "archerTower" ? paintArcherTower :
      k === "guardPost" ? paintGuardPost :
      k === "storage" ? paintStorage :
      k === "workshop" ? paintWorkshop : paintWall;
    map[k] = [painter(1), painter(2), painter(3)];
    markers[k] = paintPlotMarker(k);
  }
  return {
    buildings: map,
    markers,
    ruins: [paintWallRuins(1), paintWallRuins(2), paintWallRuins(3)],
  };
}
