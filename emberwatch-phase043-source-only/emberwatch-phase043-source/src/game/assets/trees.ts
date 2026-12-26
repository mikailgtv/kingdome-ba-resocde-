import { bayer, clamp, hash2, makeRng, noise2, type Rng } from "../core/math";
import { mix, PixelBuffer, type Color } from "../core/pixel";
import { BARK, LEAF_RAMPS, type LeafKind } from "./palette";

export type TreeShape = "oak" | "pine" | "cypress" | "bush";

export interface TreeSpec {
  shape: TreeShape;
  leaf: LeafKind;
  height: number;
  seed: number;
  /** Atmospheric tint colour and strength for distant trees. */
  haze?: Color;
  hazeAmount?: number;
}

const tint = (ramp: Color[], haze: Color | undefined, amt: number) =>
  haze === undefined || amt <= 0 ? ramp : ramp.map((c) => mix(c, haze, amt));

/** Ragged leaf cluster lit from the upper left. */
function clump(b: PixelBuffer, cx: number, cy: number, r: number, ramp: Color[], bias: number, seed: number) {
  for (let y = -r - 2; y <= r + 2; y++) {
    for (let x = -r - 2; x <= r + 2; x++) {
      const px = Math.round(cx + x);
      const py = Math.round(cy + y);
      const edge = (noise2(px / 2.2, py / 2.2, seed) - 0.5) * Math.min(5, r * 0.7);
      const d = Math.sqrt(x * x + y * y * 1.25);
      if (d > r + edge) continue;
      const light = (-x * 0.55 - y * 0.85) / r;
      const leaf = hash2((px + (py >> 1)) >> 1, py >> 1, seed) - 0.5;
      const v = 2.1 + light * 1.75 + bias + leaf * 1.5;
      const idx = clamp(Math.floor(v + bayer(px, py) * 0.5), 0, ramp.length - 1);
      b.set(px, py, ramp[idx]);
    }
  }
}

function trunk(b: PixelBuffer, cx: number, top: number, bottom: number, width: number, bark: Color[], rng: Rng) {
  for (let y = top; y <= bottom; y++) {
    const t = (y - top) / Math.max(1, bottom - top);
    const flare = t > 0.88 ? (t - 0.88) * width * 6 : 0;
    const w = Math.max(1, Math.round(width * (0.65 + t * 0.35) + flare));
    const x0 = Math.round(cx - w / 2);
    for (let i = 0; i < w; i++) {
      const u = i / w;
      let c = u < 0.25 ? bark[2] : u > 0.65 ? bark[0] : bark[1];
      if (hash2(i, y >> 2, 4) > 0.82) c = u < 0.5 ? bark[3] : bark[0];
      b.set(x0 + i, y, c);
    }
  }
  if (width >= 4 && rng.chance(0.8)) b.line(cx, top + 8, cx - width * 2, top - 4, bark[1], 2);
}

export function paintTree(spec: TreeSpec): PixelBuffer {
  const rng = makeRng(spec.seed);
  const H = Math.round(spec.height);
  const amt = spec.hazeAmount ?? 0;
  const ramp = tint(LEAF_RAMPS[spec.leaf], spec.haze, amt);
  const bark = tint(BARK, spec.haze, amt);

  if (spec.shape === "pine") {
    const W = Math.round(H * 0.56) | 1;
    const b = new PixelBuffer(W + 4, H);
    const cx = (W + 4) / 2;
    trunk(b, cx, Math.round(H * 0.6), H - 1, Math.max(2, Math.round(H / 18)), bark, rng);
    const tiers = Math.max(4, Math.round(H / 11));
    const crownBottom = H * 0.86;
    // lowest boughs first so upper tiers overlap them
    for (let t = tiers - 1; t >= 0; t--) {
      const u = (t + 1) / tiers;
      const tierBottom = 2 + (crownBottom - 2) * u;
      const tierH = (crownBottom / tiers) * 2.1;
      const half = (W / 2) * (0.18 + 0.82 * u) * rng.range(0.85, 1.05);
      for (let y = Math.floor(tierBottom - tierH); y <= tierBottom + 3; y++) {
        const k = clamp((y - (tierBottom - tierH)) / tierH, 0, 1);
        const rowHalf = half * Math.pow(k, 0.85);
        for (let x = -Math.ceil(rowHalf); x <= Math.ceil(rowHalf); x++) {
          const px = Math.round(cx + x);
          const droop = (Math.abs(x) / Math.max(1, half)) * 3;
          const fringe = noise2(px / 1.6, t, spec.seed) * 5;
          if (y > tierBottom - 3 + droop + fringe || Math.abs(x) > rowHalf - hash2(px, y, spec.seed) * 2) continue;
          const side = -x / Math.max(1, rowHalf);
          const under = k > 0.8 ? -1.1 : 0;
          const needle = noise2((x < 0 ? px + y : px - y) / 1.7, y / 2.5, spec.seed + 1) - 0.5;
          const v = 2 + side * 1.2 + under + needle * 2.4 + (k < 0.45 ? 0.6 : 0);
          b.set(px, y, ramp[clamp(Math.floor(v + bayer(px, y) * 0.5), 0, 5)]);
        }
      }
    }
    return b;
  }

  if (spec.shape === "cypress") {
    const W = Math.max(9, Math.round(H * 0.26));
    const b = new PixelBuffer(W + 6, H);
    const cx = (W + 6) / 2;
    trunk(b, cx, H - 12, H - 1, 3, bark, rng);
    const n = Math.round(H / 4);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const r = Math.max(2, Math.round((W / 2) * Math.sin(Math.PI * (0.08 + u * 0.82))));
      clump(b, cx + rng.range(-1, 1), 4 + u * (H - 16), r, ramp, -0.35, spec.seed + i);
    }
    return b;
  }

  if (spec.shape === "bush") {
    const W = Math.round(H * 1.9);
    const b = new PixelBuffer(W + 8, H + 4);
    for (let i = 0; i < 7; i++) {
      const r = Math.round(H * rng.range(0.28, 0.46));
      clump(b, 4 + r + rng.next() * Math.max(1, W - r * 2), H + 2 - r * 0.7 - rng.next() * (H - r * 1.6), r, ramp, -0.1, spec.seed + i);
    }
    return b;
  }

  // broadleaf oak
  const W = Math.round(H * 0.9);
  const b = new PixelBuffer(W + 10, H);
  const cx = (W + 10) / 2;
  trunk(b, cx, Math.round(H * 0.45), H - 1, Math.max(2, Math.round(H / 12)), bark, rng);
  const rx = W * 0.5;
  const ry = H * 0.36;
  const cy = ry + 3;
  const r = Math.max(3, Math.round(H * 0.13));
  const clumps: [number, number, number][] = [[cx, cy, Math.round(r * 1.7)]];
  const count = 16 + Math.floor(H / 8);
  for (let i = 0; i < count; i++) {
    const a = rng.next() * Math.PI * 2;
    const d = Math.sqrt(rng.next());
    clumps.push([cx + Math.cos(a) * d * (rx - r), cy + Math.sin(a) * d * (ry - r * 0.6), Math.round(r * rng.range(0.75, 1.2))]);
  }
  clumps.sort((p, q) => p[1] - q[1]);
  clumps.forEach(([x, y, rr], i) => clump(b, x, y, rr, ramp, ((cx - x) / W) * 0.9 + ((cy - y) / H) * 1.6 - 0.15, spec.seed + i));
  return b;
}

/** Alpha-aware blit between pixel buffers, bottom-centre anchored. */
export function stamp(dst: PixelBuffer, src: PixelBuffer, cx: number, bottom: number) {
  const x0 = Math.round(cx - src.w / 2);
  const y0 = Math.round(bottom - src.h);
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const c = src.data[y * src.w + x];
      if (c) dst.set(x0 + x, y0 + y, c);
    }
}
