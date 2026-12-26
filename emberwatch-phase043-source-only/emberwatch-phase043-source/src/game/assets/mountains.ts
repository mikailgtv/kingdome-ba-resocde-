import { bayer, clamp, makeRng, mod, noise2 } from "../core/math";
import { mix, PixelBuffer, rgb, type Color } from "../core/pixel";
import type { Surface } from "../core/surface";

export interface RangeStyle {
  seed: number;
  height: number;
  peaks: number;
  minPeak: number;
  maxPeak: number;
  rock: [string, string, string, string]; // deep shade, shade, lit, highlight
  snow: [string, string] | null;
  snowLine: number;
  fog: string;
  fogDepth: number;
}

export const STRIP = 1024;

/** A seamlessly tiling mountain range with faceted light, snow caps and base fog. */
export function paintRange(s: RangeStyle): Surface {
  const rng = makeRng(s.seed);
  const H = s.height;
  const b = new PixelBuffer(STRIP, H, true);
  const peaks = Array.from({ length: s.peaks }, (_, i) => ({
    x: ((i + rng.range(0.15, 0.85)) / s.peaks) * STRIP,
    h: rng.range(s.minPeak, s.maxPeak),
    l: rng.range(0.75, 1.25),
    r: rng.range(0.75, 1.25),
  }));

  const ridge = new Float32Array(STRIP);
  for (let x = 0; x < STRIP; x++) {
    let h = H * 0.22 + noise2(x / 64, 0, s.seed, STRIP / 64) * H * 0.12;
    for (const p of peaks) {
      let d = mod(x - p.x + STRIP / 2, STRIP) - STRIP / 2;
      d = d < 0 ? -d / p.l : d / p.r;
      const flank = p.h - d * 0.72 + Math.max(0, 14 - d) * 0.25;
      h = Math.max(h, flank);
    }
    h += (noise2(x / 16, 3, s.seed, STRIP / 16) - 0.5) * 13 + (noise2(x / 4, 7, s.seed, STRIP / 4) - 0.5) * 4;
    ridge[x] = clamp(h, 4, H - 2);
  }
  const at = (x: number) => ridge[mod(Math.round(x), STRIP)];

  const [deep, shade, lit, high] = s.rock.map((c) => rgb(c));
  const snow = s.snow?.map((c) => rgb(c));
  const fog = rgb(s.fog);

  for (let x = 0; x < STRIP; x++) {
    const top = H - at(x);
    for (let y = Math.floor(top); y < H; y++) {
      const depth = y - top;
      const elev = H - y;
      // slanted, jittered sampling of the ridge creates craggy faces running downhill
      const jitter = (noise2(x / 11, y / 11, s.seed + 5) - 0.5) * 22 + (noise2(x / 4, y / 5, s.seed + 9) - 0.5) * 6;
      const sx = x + jitter;
      const slope = at(sx + depth * 0.42 + 4) - at(sx + depth * 0.42 - 4);
      const slope2 = at(sx - depth * 0.55 + 7) - at(sx - depth * 0.55 - 7);
      const face = depth < 26 ? slope : slope * 0.5 + slope2 * 0.5;
      const isLit = face > 0.4;
      const strata = noise2((x + y * 0.8) / 7, (y - x * 0.3) / 3, s.seed + 2);
      let c: Color = isLit ? (strata > 0.74 ? high : lit) : strata < 0.3 ? deep : shade;
      if (isLit && strata < 0.2) c = shade;
      if (depth < 1.5) c = isLit ? high : lit;

      if (snow) {
        const line = s.snowLine + (noise2(x / 7, y / 13, s.seed + 3) - 0.5) * 34 + (isLit ? -5 : 7);
        if (elev > line) c = isLit ? snow[0] : snow[1];
      }
      // stepped, dithered valley fog
      const f = clamp(1 - elev / s.fogDepth, 0, 1) * 7;
      const step = Math.floor(f) + (f % 1 > bayer(x, y) ? 1 : 0);
      b.set(x, y, mix(c, fog, (step / 7) * 0.94));
    }
  }
  return b.toSurface();
}

export const RANGES: Record<"far" | "mid" | "near", RangeStyle> = {
  far: {
    seed: 31, height: 190, peaks: 5, minPeak: 105, maxPeak: 182,
    rock: ["#7396bd", "#7e9fc4", "#98b6d2", "#adc7dc"], snow: ["#eef3f2", "#b5cbe0"], snowLine: 122,
    fog: "#c3dae2", fogDepth: 105,
  },
  mid: {
    seed: 72, height: 150, peaks: 7, minPeak: 65, maxPeak: 135,
    rock: ["#4d6b94", "#58779e", "#7794b1", "#8ea9be"], snow: ["#dbe7ea", "#94afc9"], snowLine: 108,
    fog: "#b0cbda", fogDepth: 88,
  },
  near: {
    seed: 118, height: 108, peaks: 9, minPeak: 45, maxPeak: 92,
    rock: ["#385269", "#426075", "#567681", "#6b8a89"], snow: null, snowLine: 999,
    fog: "#94b4bd", fogDepth: 68,
  },
};
