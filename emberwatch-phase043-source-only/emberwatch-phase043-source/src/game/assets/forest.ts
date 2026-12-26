import { bayer, clamp, makeRng, noise2 } from "../core/math";
import { mix, PixelBuffer, rgb } from "../core/pixel";
import type { Surface } from "../core/surface";
import { STRIP } from "./mountains";
import { LEAF_RAMPS, type LeafKind } from "./palette";
import { paintTree, stamp, type TreeShape } from "./trees";

export interface ForestStyle {
  seed: number;
  height: number;
  treeMin: number;
  treeMax: number;
  spacing: number;
  haze: string;
  hazeAmount: number;
  floor: number;
  mist: number;
}

/** A seamless band of mixed woodland for one parallax depth. */
export function paintForestBand(s: ForestStyle): Surface {
  const rng = makeRng(s.seed);
  const b = new PixelBuffer(STRIP, s.height, true);
  const haze = rgb(s.haze);

  // rolling undergrowth mass behind the trunks
  const floorRamp = LEAF_RAMPS.pine.map((c) => mix(c, haze, s.hazeAmount));
  for (let x = 0; x < STRIP; x++) {
    const h = s.floor + noise2(x / 32, 1, s.seed, STRIP / 32) * 16 + noise2(x / 4, 2, s.seed, STRIP / 4) * 4;
    for (let y = Math.floor(s.height - h); y < s.height; y++) {
      const n = noise2(x / 3, y / 3, s.seed, 0);
      const d = y - (s.height - h);
      b.set(x, y, floorRamp[clamp(Math.floor((d < 4 ? 3 : 1.6) + n * 1.6 - d * 0.02), 0, 5)]);
    }
  }

  let x = 0;
  while (x < STRIP) {
    // groves: noise decides whether a stretch is pine or broadleaf
    const grove = noise2(x / 128, 5, s.seed, STRIP / 128);
    const roll = rng.next();
    let shape: TreeShape = grove > 0.52 ? "pine" : "oak";
    if (roll > 0.86) shape = shape === "pine" ? "oak" : "pine";
    else if (roll < 0.07) shape = "cypress";
    const leaf: LeafKind =
      shape === "pine" || shape === "cypress" ? "pine" : rng.chance(0.04) && s.hazeAmount > 0.5 ? "autumn" : rng.chance(0.35) ? "olive" : "oak";
    const height = rng.range(s.treeMin, s.treeMax) * (shape === "oak" ? 0.82 : 1);
    const tree = paintTree({ shape, leaf, height, seed: s.seed * 100 + Math.floor(x), haze, hazeAmount: s.hazeAmount });
    stamp(b, tree, x, s.height - rng.range(2, s.floor * 0.6));
    x += s.spacing * rng.range(0.6, 1.35);
  }

  // ground mist, dithered
  if (s.mist > 0) {
    for (let y = s.height - s.mist; y < s.height; y++) {
      const f = ((y - (s.height - s.mist)) / s.mist) * 6;
      for (let xx = 0; xx < STRIP; xx++) {
        const i = y * STRIP + xx;
        if (!b.data[i]) continue;
        const step = Math.floor(f) + (f % 1 > bayer(xx, y) ? 1 : 0);
        b.data[i] = mix(b.data[i], haze, (step / 6) * 0.55);
      }
    }
  }
  return b.toSurface();
}

export const FORESTS: Record<"far" | "mid" | "near", ForestStyle> = {
  far: { seed: 210, height: 80, treeMin: 26, treeMax: 52, spacing: 10, haze: "#8fb1bd", hazeAmount: 0.66, floor: 20, mist: 40 },
  mid: { seed: 340, height: 100, treeMin: 36, treeMax: 70, spacing: 16, haze: "#85aaae", hazeAmount: 0.43, floor: 17, mist: 34 },
  near: { seed: 470, height: 130, treeMin: 48, treeMax: 98, spacing: 34, haze: "#7ea19c", hazeAmount: 0.2, floor: 10, mist: 26 },
};
