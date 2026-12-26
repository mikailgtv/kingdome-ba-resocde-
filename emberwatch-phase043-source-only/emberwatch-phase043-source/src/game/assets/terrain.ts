import { bayer, clamp, hash2, makeRng, noise2 } from "../core/math";
import { PixelBuffer } from "../core/pixel";
import type { Surface } from "../core/surface";
import { WORLD } from "../config";
import { STRIP } from "./mountains";
import { GRASS, ROCK, SOIL } from "./palette";

/** Rows of the terrain surface that sit above the walkable line. */
export const TERRAIN_OVERHANG = 6;

/** Flat walkable strip: turf, packed soil, embedded stones and a waterside rock edge. */
export function paintTerrain(): Surface {
  const rng = makeRng(WORLD.seed);
  const D = WORLD.bankDepth;
  const O = TERRAIN_OVERHANG;
  const b = new PixelBuffer(STRIP, O + D + 3, true);

  for (let x = 0; x < STRIP; x++) {
    for (let y = 0; y < D; y++) {
      const n = noise2(x / 8, y / 4, 61, STRIP / 8);
      const v = 3.4 - y * 0.14 + (n - 0.5) * 2.2 + (hash2(x, y, 3) - 0.5) * 0.9;
      b.set(x, O + y, SOIL[clamp(Math.floor(v + bayer(x, y) * 0.6), 0, 5)]);
    }
  }

  const stone = (cx: number, cy: number, rx: number, ry: number) => {
    for (let y = -ry - 1; y <= ry + 1; y++)
      for (let x = -rx - 1; x <= rx + 1; x++) {
        const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
        if (d > 1.45) continue;
        if (d > 1) b.set(cx + x, cy + y, SOIL[0]);
        else {
          const l = -x / rx - (y / ry) * 1.4;
          b.set(cx + x, cy + y, ROCK[l > 0.9 ? 3 : l > 0 ? 2 : l > -0.9 ? 1 : 0]);
        }
      }
  };
  for (let i = 0; i < 150; i++)
    stone(rng.int(0, STRIP), O + rng.int(9, D - 7), rng.int(1, 4), rng.int(1, 2));
  // waterline boulders
  for (let x = 0; x < STRIP; x += rng.int(7, 12))
    stone(x, O + D - 3 + rng.int(-1, 1), rng.int(4, 7), rng.int(2, 3));

  // turf
  for (let x = 0; x < STRIP; x++) {
    const fringe = 4 + Math.floor(noise2(x / 5, 0, 13) * 4 + (hash2(x, 1, 8) > 0.85 ? 2 : 0));
    for (let y = 0; y < fringe; y++) {
      const v = y === 0 ? 5 : y === 1 ? 4 : y < 3 ? 3 : y < fringe - 1 ? 2 : 1;
      const jitter = hash2(x >> 1, y, 21);
      b.set(x, O + y, GRASS[clamp(v + (jitter > 0.82 ? 1 : jitter < 0.18 ? -1 : 0), 0, 6)]);
    }
    b.set(x, O + fringe, SOIL[0]);
    // blades breaking the silhouette
    const blade = hash2(x, 0, 77);
    if (blade > 0.55) {
      const h = blade > 0.93 ? 3 : blade > 0.8 ? 2 : 1;
      for (let j = 1; j <= h; j++) b.set(x, O - j, GRASS[j === h ? 5 : 4]);
    }
  }
  // dangling roots
  for (let i = 0; i < 90; i++) {
    let x = rng.int(0, STRIP);
    let y = O + 6;
    const len = rng.int(3, 9);
    for (let j = 0; j < len; j++) {
      b.set(x, y++, SOIL[5]);
      if (rng.chance(0.4)) x += rng.chance(0.5) ? 1 : -1;
    }
  }
  return b.toSurface();
}
