import { clamp, hash2, mod } from "../core/math";
import { PixelBuffer, rgb } from "../core/pixel";
import type { Ctx, Surface } from "../core/surface";
import type { DynamicLighting } from "../lighting/DynamicLighting";
import { WORLD } from "../config";

const SPECIES = [
  ["#27364b", "#864434", "#d27238", "#ffbd65", "#ffe5a3"],
  ["#122d40", "#195569", "#3a8d98", "#7ac8c7", "#cff8d9"],
  ["#242d47", "#3d5673", "#768c9d", "#bcc9c2", "#fff1ce"],
  ["#382946", "#b54a32", "#eb8839", "#f6ce78", "#fff2c6"],
].map(palette => palette.map(c => rgb(c)));

// Right-facing perch, minnows and koi. Only the tail and fins change per cel.
const FISH = [
  ["........21......", "......1122211...", ".....122332221..", "...122333442331.", "..22232343333031", "....23334433332.", ".....144444442..", ".......21.12...."],
  [".......1......", ".....1211.....", "....12321211..", "..12323123331.", "..223332333031", "....233334332.", ".....144441...", ".......12....."],
  [".....1.....", "...112211..", "..12333301.", "...23334431", "....144411.", "......1...."],
  ["..........21........", ".......21222........", ".....13314441311....", "....12224144122131..",
   "...2321344412223421.", "..224433314434441031", "....443321443344332.", ".....3444344223342..",
   ".......231444441....", "............22......"],
];

export function paintFish() {
  return FISH.map((rows, kind) => {
    const ramp = SPECIES[kind];
    return [0, -1, -1, 0, 1, 1].map((dy, f) => {
      const b = new PixelBuffer(rows[0].length + 2, rows.length + 2);
      const centre = Math.floor(rows.length / 2) + 1;
      rows.forEach((row, j) => {
        for (let x = 0; x < row.length; x++) if (row[x] !== ".") b.set(x + 2, j + 1, ramp[+row[x]]);
      });
      const spread = kind === 2 ? 1 : kind === 3 ? 3 : 2;
      for (let i = 0; i < 5; i++) {
        const y = centre + Math.round((1 - i / 4) * dy);
        const r = Math.max(0, spread - (i >> 1));
        b.rect(i + (f % 3 === 2 ? 1 : 0), y - r, 1, r * 2 + 1, ramp[i % 2 ? 1 : 2]);
        if (kind === 3 && i < 2) b.set(i, y, 0);
      }
      b.rect(b.w - 7, centre + 1 + Math.max(0, dy), 2, 1, ramp[1]);
      return b.toSurface();
    });
  });
}

// Fish keep home ranges in world space. Slower turns, quick darts and a different
// feeding interval for each fish are all deterministic, even when off camera.
const shoal = Array.from({ length: 33 }, (_, i) => ({
  x: WORLD.castleX + (i - 16) * 99 + hash2(i, 1) * 25,
  kind: i % 8 === 0 ? 3 : (i + Math.floor(hash2(i, 2) * 2)) % 3,
  radius: 26 + hash2(i, 5) * 48,
  pace: 0.16 + hash2(i, 6) * 0.28,
  phase: hash2(i, 4) * 6.28,
  depth: i % 8 === 0 ? 0.78 : 0.28 + hash2(i, 7) * 0.5,
  interval: 12 + hash2(i, 8) * 19,
  feed: i === 15 ? 10 + hash2(i, 8) * 19 : hash2(i, 9) * 16,
}));

function swim(fish: typeof shoal[number], t: number) {
  const u = fish.phase + t * fish.pace;
  return fish.x + fish.radius * Math.sin(u + 0.24 * Math.sin(3 * u + fish.phase));
}

function ripple(ctx: Ctx, x: number, y: number, seconds: number, glint: string) {
  const tick = Math.floor(seconds * 14);
  const half = 4 + tick;
  const v = Math.floor(half / 9);
  ctx.globalAlpha = Math.max(0, 0.86 - tick / 23);
  ctx.fillStyle = glint;
  ctx.fillRect(x - half, y + 2, 4, 1);
  ctx.fillRect(x + half - 3, y + 2, 4, 1);
  ctx.fillRect(x - (half >> 1), y + v + 3, half, 1);
  ctx.fillRect(x - (half >> 1), y + 1 - v, half - 1, 1);
}

export function drawFish(ctx: Ctx, atlas: Surface[][], light: DynamicLighting, origin: number, top: number, depth: number, t: number) {
  if (depth < 14) return;
  for (const fish of shoal) {
    if (fish.x + origin < -100 || fish.x + origin > ctx.canvas.width + 100) continue;
    const x = swim(fish, t);
    const dir = swim(fish, t + 0.04) < x ? -1 : 1;
    const pace = t * (5 + 12 * fish.pace) + fish.phase;
    const sprite = atlas[fish.kind][Math.floor(pace) % 6];
    const seconds = mod(t + fish.feed + 2, fish.interval) - 2;
    const rising = Math.max(0, 1 - Math.abs(seconds) / 1.7);
    const reach = (depth - 13) * fish.depth + Math.sin(pace / 7) * 2.5;
    const d = clamp(reach * (1 - rising * rising * (3 - 2 * rising)), 0, depth - sprite.height - 2);
    const y = top + 1 + Math.round(d);
    ctx.save();
    ctx.translate(Math.round(x + origin), y);
    ctx.scale(dir, 1);
    ctx.globalAlpha = 0.96 - fish.depth * 0.21 + light.night * 0.09;
    ctx.drawImage(light.lit(sprite, "fish"), -(sprite.width >> 1), 0);
    ctx.restore();
    const breath = mod(t + fish.phase * 4, 6);
    if (breath < 1.9 && d > 5) {
      ctx.fillStyle = light.glintColour;
      for (let j = 0; j < 3; j++) {
        const lift = (breath - j * 0.31) * 14;
        if (lift < 0 || lift > d) continue;
        const bx = Math.round(swim(fish, t - lift / 14) + origin + dir * (sprite.width >> 1) + Math.sin(lift / 4));
        const by = y - Math.round(lift);
        ctx.globalAlpha = 0.65 * (1 - lift / d);
        ctx.fillRect(bx, by, 1, 1);
        if (j === 0) ctx.fillRect(bx + 1, by + 1, 1, 1);
      }
      ctx.globalAlpha = 1;
    }
    if (seconds >= 0 && seconds < 1.4) {
      ripple(ctx, Math.round(origin + swim(fish, t - seconds)), top, seconds, light.glintColour);
    }
  }
  ctx.globalAlpha = 1;
}