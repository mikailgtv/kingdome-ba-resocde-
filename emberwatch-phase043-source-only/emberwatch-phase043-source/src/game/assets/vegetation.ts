import { makeRng } from "../core/math";
import { mix, PixelBuffer, rgb } from "../core/pixel";
import type { Surface } from "../core/surface";
import { GRASS, ROCK } from "./palette";

export type PlantKind = "grass" | "tall" | "flower" | "fern" | "reed";

/** Frames of one plant bent by increasing wind strength (index 2 = upright). */
export type PlantFrames = Surface[];

export const WIND_FRAMES = 5;

export function paintPlant(kind: PlantKind, seed: number, shade = 0): PlantFrames {
  const W = kind === "fern" ? 30 : 22;
  const H = kind === "reed" ? 30 : kind === "tall" ? 16 : kind === "fern" ? 15 : kind === "flower" ? 12 : 9;
  const dark = rgb("#0c1c24");
  const g = (i: number) => mix(GRASS[i], dark, shade);
  const petals = ["#f4efe0", "#f2c84b", "#d9566b", "#8f7fd6"].map((c) => mix(rgb(c), dark, shade));

  return Array.from({ length: WIND_FRAMES }, (_, f) => {
    const rng = makeRng(seed); // same plant for every frame
    const b = new PixelBuffer(W, H);
    const bend = (f - 2) * (H / 16);
    const stem = (x0: number, h: number, lean: number, c: number, tip: number) => {
      let px = x0;
      for (let j = 0; j < h; j++) {
        const t = j / h;
        px = Math.round(x0 + (lean + bend) * t * t);
        b.set(px, H - 1 - j, j > h - 3 ? tip : c);
      }
      return { x: px, y: H - h };
    };

    if (kind === "fern") {
      for (let i = 0; i < 9; i++) {
        const dir = (i / 8) * 2 - 1;
        const len = rng.range(8, 13);
        for (let j = 0; j < len; j++) {
          const t = j / len;
          const x = Math.round(W / 2 + dir * j + bend * t * t);
          const y = Math.round(H - 1 - Math.sin(t * 2.3) * (H - 4) * (1 - Math.abs(dir) * 0.45));
          b.set(x, y, g(t > 0.6 ? 4 : 3));
          b.set(x, y + 1, g(2));
          if (j % 2) b.set(x, y + 2, g(1));
        }
      }
      return b.toSurface();
    }

    const blades = kind === "reed" ? 9 : kind === "tall" ? 11 : 9;
    for (let i = 0; i < blades; i++) {
      const x = rng.int(5, W - 6);
      const h = Math.round(rng.range(H * 0.4, H - (kind === "flower" ? 4 : 1)));
      const c = rng.int(2, 3);
      const tip = stem(x, h, rng.range(-3, 3), g(c), g(c + 2));
      if (kind === "reed" && i % 3 === 0) b.rect(tip.x, tip.y + 2, 2, 5, mix(rgb("#8a5532"), dark, shade));
    }
    if (kind === "flower") {
      const col = petals[seed % petals.length];
      for (let i = 0; i < 4; i++) {
        const tip = stem(rng.int(5, W - 6), rng.int(5, H - 2), rng.range(-2, 2), g(3), g(3));
        b.set(tip.x, tip.y - 1, col);
        b.set(tip.x - 1, tip.y, col);
        b.set(tip.x + 1, tip.y, col);
        b.set(tip.x, tip.y + 1, col);
        b.set(tip.x, tip.y, mix(rgb("#e99b2d"), dark, shade));
      }
    }
    return b.toSurface();
  });
}

export function paintRock(seed: number, w: number, shade = 0): Surface {
  const rng = makeRng(seed);
  const h = Math.max(4, Math.round(w * 0.55));
  const b = new PixelBuffer(w, h);
  const dark = rgb("#14202a");
  const split = rng.range(0.35, 0.6);
  for (let x = 0; x < w; x++) {
    const u = x / (w - 1);
    const top = Math.round(h - Math.pow(Math.sin(Math.PI * (0.08 + u * 0.84)), 0.6) * h * (u < split ? 1 : 0.8));
    for (let y = top; y < h; y++) {
      let v = u < split ? 3 : 2;
      if (y === top) v += 1;
      if (y > h - 3) v -= 1;
      if (rng.chance(0.1)) v -= 1;
      b.set(x, y, mix(ROCK[Math.max(0, v)], dark, shade));
    }
    if (rng.chance(0.55)) b.set(x, top, mix(GRASS[3], dark, shade));
  }
  b.outline(mix(ROCK[0], dark, shade));
  return b.toSurface();
}
