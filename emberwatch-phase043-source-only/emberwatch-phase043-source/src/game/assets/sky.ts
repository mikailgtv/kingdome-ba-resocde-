import { bayer, clamp, makeRng, noise2 } from "../core/math";
import { mix, PixelBuffer, rgb, type Color } from "../core/pixel";
import type { Surface } from "../core/surface";

/** Banded, dithered gradient. The dither repeats every 4 px, so a 4 px wide tile covers any view. `horizon` is the row where the warm haze peaks. */
export function paintSky(w: number, h: number, horizon: number, stops: Color[]): Surface {
  const b = new PixelBuffer(w, h);
  const bands = 26;
  for (let y = 0; y < h; y++) {
    const t = clamp(y / horizon, 0, 1) * bands;
    for (let x = 0; x < w; x++) {
      // dither only near band edges so the sky stays calm
      const f = t - Math.floor(t);
      const step = Math.floor(t) + (f > 0.6 && (f - 0.6) / 0.4 > bayer(x, y) ? 1 : 0);
      const p = (step / bands) * (stops.length - 1);
      const i = Math.min(Math.floor(p), stops.length - 2);
      b.set(x, y, mix(stops[i], stops[i + 1], p - i));
    }
  }
  return b.toSurface();
}

/** A puffy cumulus lit from the upper left. */
export function paintCloud(seed: number, width: number): Surface {
  const rng = makeRng(seed);
  const height = Math.round(width * 0.46) + 8;
  const b = new PixelBuffer(width, height);
  const base = height - 5;
  const puffs: [number, number, number][] = [];
  const n = 9 + Math.floor(width / 12);
  for (let i = 0; i < n; i++) {
    const u = (i + rng.next()) / n;
    const envelope = Math.sin(Math.PI * clamp(u, 0.05, 0.95));
    const r = Math.max(4, envelope * width * rng.range(0.08, 0.19));
    const cx = clamp(u * width, r + 1, width - r - 1);
    const cy = base - r * rng.range(0.35, 0.8) - rng.next() * envelope * height * 0.22;
    puffs.push([cx, Math.max(r + 1, cy), r]);
  }
  const tones = ["#9dbcd9", "#bcd3e6", "#dce8ee", "#f3f4ec", "#fffbee"].map((s) => rgb(s));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let best = -1;
      let light = 0;
      for (const [cx, cy, r] of puffs) {
        const dx = x - cx;
        const dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r * r) continue;
        const z = Math.sqrt(r * r - d2);
        const score = z + cy * 0.35;
        if (score > best) {
          best = score;
          light = (-dx * 0.5 - dy * 0.75 + z * 0.35) / r;
        }
      }
      if (best < 0 || y > base + Math.round(noise2(x / 9, 0, seed) * 3)) continue;
      const vertical = (base - y) / (height * 0.6);
      const v = light * 0.55 + vertical * 0.75 + (noise2(x / 5, y / 4, seed) - 0.5) * 0.28;
      const t = clamp(v * 4.2, 0, 3.999);
      const idx = Math.floor(t) + (t % 1 > 0.7 && (t % 1) - 0.7 > bayer(x, y) * 0.3 ? 1 : 0);
      b.set(x, y, tones[Math.min(4, idx)]);
    }
  }
  return b.toSurface();
}

export const FOG_WIDTH = 768;

/** Seamless drifting fog bank with ragged, dithered translucency. */
export function paintFogBank(seed: number, h: number): Surface {
  const b = new PixelBuffer(FOG_WIDTH, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < FOG_WIDTH; x++) {
      const n = noise2(x / 48, y / 12, seed, FOG_WIDTH / 48) * 0.65 + noise2(x / 16, y / 5, seed + 1, FOG_WIDTH / 16) * 0.35;
      const v = y / h;
      const body = Math.sin(Math.PI * Math.min(1, v * 0.62 + 0.02)) * 1.25;
      const f = clamp((n - 0.36) * 2.6 * body, 0, 1) * 6;
      const level = Math.floor(f) + (f % 1 > bayer(x, y) ? 1 : 0);
      if (level) b.set(x, y, rgb("#ffffff", level * 24));
    }
  return b.toSurface();
}

export const MOON_RADIUS = 11;

/** Waxing moon with maria, craters and a soft terminator. */
export function paintMoon(): Surface {
  const r = MOON_RADIUS;
  const b = new PixelBuffer(r * 2 + 1, r * 2 + 1);
  const tones = ["#5b6f9e", "#a9bad6", "#d3dfec", "#eef4f4", "#fffdf0"].map((c) => rgb(c));
  const craters = [[-3, -4, 2.6], [3, 1, 3.2], [-4, 4, 2.2], [4, -5, 1.6], [0, 7, 1.7]];
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r + 4) continue;
      let v = 3.4 - (x + y) * 0.06;
      for (const [cx, cy, cr] of craters) if ((x - cx) ** 2 + (y - cy) ** 2 < cr * cr) v -= 1.2;
      const shade = (x + 13) ** 2 + (y + 5) ** 2 > 22.5 * 22.5;
      if (shade) v = 0;
      b.set(x + r, y + r, tones[clamp(Math.floor(v + bayer(x + r, y + r) * 0.5), 0, 4)]);
    }
  return b.toSurface();
}
