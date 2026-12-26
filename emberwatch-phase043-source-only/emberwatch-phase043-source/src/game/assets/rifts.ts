import { clamp, hash2 } from "../core/math";
import { PixelBuffer, rgb, type Color } from "../core/pixel";
import type { Surface } from "../core/surface";
import { makeGlow } from "../lighting/lighting";
import { RIFT_LAYOUT, type RiftSize, type RiftSpec } from "../enemies/EnemyConfig";

const INK = rgb("#0d0810");
const ROCK = [rgb("#120b12"), rgb("#1f1420"), rgb("#33222c"), rgb("#4a3340"), rgb("#6b4a52")];
const CHARR = [rgb("#180a10"), rgb("#2b0e14"), rgb("#45141a"), rgb("#5f1b1c")];
const LAVA = [rgb("#4a120c"), rgb("#7d2410"), rgb("#b8350f"), rgb("#ff6c1c"), rgb("#ffa32a"), rgb("#ffd85a")];
const DIM_EMBER = [rgb("#7d2410"), rgb("#c03c0e"), rgb("#ff6c1c")];
/** Abyssal runes are etched in dim crimson with a faint ember core. */
const RUNE = [rgb("#8c2418"), rgb("#c64520"), rgb("#3a0d10")];

export interface RiftSprite {
  width: number;
  height: number;
  /** Volcanic rim rocks and the dark, gaping interior of the opened fissure. */
  open: Surface;
  /** Thin dark cracks of the sealed fissure, shown through the daytime. */
  dormant: Surface;
  /** Three animated lava cels clipped to the fissure interior. */
  lava: Surface[];
  /** Slowly pulsing molten under-glow drawn beneath the animated lava cels. */
  deep: Surface;
  /** Foreground lower lip drawn over emerging demons so they climb out from inside. */
  mouth: Surface;
}

const RIFT_DIMS: Record<RiftSize, { w: number; h: number }> = {
  small: { w: 48, h: 18 },
  medium: { w: 66, h: 22 },
  large: { w: 86, h: 28 },
  ancient: { w: 118, h: 30 },
};

/** Stable per-rift seed so every fissure has a handcrafted, unique silhouette. */
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

interface InteriorRow {
  x0: number;
  x1: number;
  branch?: { x: number; half: number }[];
}

function riftShape(size: RiftSize, seed: number) {
  const { w, h } = RIFT_DIMS[size];
  const rows: InteriorRow[] = [];
  const centre = Math.round(h * 0.52);
  const branchChance = size === "ancient" ? 0.16 : size === "large" ? 0.13 : size === "medium" ? 0.11 : 0.06;
  for (let x = 0; x < w; x++) {
    const u = x / (w - 1);
    const bulge = Math.pow(Math.sin(Math.PI * clamp(u, 0.04, 0.96)), 0.7);
    const wob = Math.sin(x * 0.42 + seed * 9) * 1.4 + (hash2(x, Math.round(seed * 31), 5) - 0.5) * 3.0;
    const half = Math.max(0, Math.round(bulge * (h * 0.32) + wob * 0.5));
    const row: InteriorRow = { x0: clamp(centre - half, 1, h - 2), x1: clamp(centre + half, 1, h - 2) };
    // Branching side-cracks: wider fissures fracture more violently.
    if (hash2(x, Math.round(seed * 53), 7) > 1 - branchChance) {
      const dir = hash2(x, 3, 9) > 0.5 ? 1 : -1;
      row.branch = [{ x: Math.round(x + dir * 2), half: 2 + (x % 2) }];
    }
    rows.push(row);
  }
  return { w, h, rows };
}

/** Etches a small demonic rune (3×5 pixels) into the volcanic rock. */
function paintRune(buf: PixelBuffer, x: number, y: number, tint: Color) {
  const glyph = ["#.#", ".#.", "#.#", ".#.", "#.#"];
  glyph.forEach((row, j) => {
    row.split("").forEach((cell, i) => {
      if (cell === "#") buf.set(x + i, y + j, tint);
    });
  });
}

function paintRiftById(spec: RiftSpec): RiftSprite {
  const seed = hashStr(spec.id);
  const { w, h, rows } = riftShape(spec.size, seed);
  const ancient = spec.size === "ancient";
  const open = new PixelBuffer(w, h);
  const dormant = new PixelBuffer(w, h);
  const mouth = new PixelBuffer(w, h);
  const deep = new PixelBuffer(w, h);
  const lava: PixelBuffer[] = [0, 1, 2].map(() => new PixelBuffer(w, h));

  // Ancient Abyssal Rifts carry demonic symbols etched into the rim rock.
  if (ancient) {
    for (let r = 0; r < 6; r++) {
      const rx = 8 + Math.round(hash2(r, 41, seed) * (w - 18));
      const ry = Math.max(1, Math.round(h * 0.14 + hash2(r, 43, seed) * h * 0.2));
      paintRune(open, rx, ry, hash2(r, 47, seed) > 0.5 ? RUNE[1] : RUNE[0]);
      if (hash2(r, 49, seed) > 0.6) paintRune(dormant, rx, ry, RUNE[2]);
    }
  }

  for (let x = 0; x < w; x++) {
    const { x0, x1, branch } = rows[x];
    const rimTop = Math.max(0, x0 - 3 - Math.round(hash2(x, 1, 3) * 2));
    const rimBottom = Math.min(h - 1, x1 + 3 + Math.round(hash2(x, 2, 4) * 2));
    for (let y = rimTop; y <= rimBottom; y++) {
      const inside = y >= x0 && y <= x1;
      if (inside) {
        const depth = (y - x0) / Math.max(1, x1 - x0);
        open.set(x, y, CHARR[clamp(Math.floor(depth * 3.4), 0, 3)]);
        if (y > h - 5) mouth.set(x, y, ROCK[clamp(1 + Math.floor(hash2(x, y, 9) * 2), 0, 2)]);
        continue;
      }
      const jag = hash2(x, y, 11);
      // Blackened volcanic rock rim, scorched at the edges
      open.set(x, y, y < x0 ? (jag > 0.6 ? ROCK[3] : jag > 0.28 ? ROCK[2] : ROCK[1]) : jag > 0.58 ? ROCK[2] : ROCK[1]);
      if (y > x1 && y <= x1 + 3) mouth.set(x, y, jag > 0.5 ? ROCK[2] : ROCK[1]);
    }
    // Irregular glowing edges: molten light leaking between the rim rocks.
    if (x0 > 0 && hash2(x, 61, 12) > 0.58) open.set(x, x0 - 1, hash2(x, 63, 12) > 0.82 ? LAVA[4] : LAVA[3]);
    if (x1 < h - 1 && hash2(x, 65, 12) > 0.62) open.set(x, x1 + 1, hash2(x, 67, 12) > 0.86 ? LAVA[4] : LAVA[3]);
    // Jagged volcanic rocks jutting from the rim
    if (hash2(x, 7, 5) > 0.86) {
      open.set(x, rimTop - 1, ROCK[3]);
      open.set(x + 1, rimTop - 1, ROCK[2]);
    }
    if (hash2(x, 8, 6) > 0.84) open.set(x, Math.min(h - 1, rimBottom + 1), ROCK[2]);
    if (branch) {
      for (const br of branch) {
        open.set(br.x, clamp(x0 + 2, 0, h - 1), ROCK[1]);
        open.set(br.x, clamp(x0 + 1, 0, h - 1), CHARR[2]);
      }
    }

    // Daytime dormant state: a thin, jagged fissure with charred rim and faint embers
    const crackY = x0 + Math.round((x1 - x0) * 0.45);
    const gap = hash2(x, 12, 8);
    if (gap > 0.1) {
      dormant.set(x, crackY, CHARR[3]);
      dormant.set(x, crackY + 1, CHARR[3]);
      dormant.set(x, crackY + 2, CHARR[2]);
      // Branching hairline cracks
      if (hash2(x, 21, 14) > 0.8) {
        dormant.set(x + (x % 2 ? 1 : -1), crackY - 1, CHARR[1]);
        dormant.set(x + (x % 2 ? 2 : -2), crackY - 1, CHARR[0]);
      }
      if (gap > 0.42) dormant.set(x, crackY - 1, CHARR[1]);
      if (hash2(x, 14, 10) > 0.86) dormant.set(x, crackY + 1, DIM_EMBER[2]);
      else if (hash2(x, 14, 10) > 0.7) dormant.set(x, crackY + 2, DIM_EMBER[1]);
    }
    if (hash2(x, 16, 13) > 0.72) {
      dormant.set(x, rimTop, CHARR[1]);
      dormant.set(x, rimBottom, CHARR[1]);
    }

    // Animated lava cels inside the opened fissure
    for (let cel = 0; cel < 3; cel++) {
      const shift = cel * 3 + Math.floor(x / 3);
      const wave = Math.sin(x * 0.5 + shift * 0.8) * 0.5 + 0.5;
      const hot = hash2(x, shift, 21);
      for (let y = x0; y <= x1; y++) {
        const band = (y - x0) / Math.max(1, x1 - x0);
        let tone: Color = LAVA[1];
        if (band > 0.55 && wave > 0.82 && hot > 0.55) tone = LAVA[5];
        else if (band <= 0.72 && wave > 0.62) tone = LAVA[3];
        else if (band <= 0.72 && wave > 0.36) tone = LAVA[2];
        else if (hot > 0.86) tone = LAVA[4];
        const cel2 = band > 0.86 ? LAVA[0] : tone;
        lava[cel].set(x, y, cel2);
      }
    }

    // Molten under-glow: a deeper, darker stratum that pulses beneath the surface lava.
    for (let y = x0; y <= x1; y++) {
      const band = (y - x0) / Math.max(1, x1 - x0);
      deep.set(x, y, band < 0.4 ? CHARR[3] : band < 0.7 ? LAVA[1] : hash2(x, y, 31) > 0.7 ? LAVA[2] : LAVA[0]);
    }
  }
  for (const buf of [open, dormant, mouth, deep, ...lava]) buf.outline(INK);
  return {
    width: w,
    height: h,
    open: open.toSurface(),
    dormant: dormant.toSurface(),
    lava: lava.map((l) => l.toSurface()),
    deep: deep.toSurface(),
    mouth: mouth.toSurface(),
  };
}

/** One uniquely-shaped sprite per permanent rift, indexed by RIFT_LAYOUT order. */
export function paintRiftSprites(): RiftSprite[] {
  return RIFT_LAYOUT.map(paintRiftById);
}

/** Dithered warm glow sprites used to light the terrain around an open rift. */
export function paintRiftGlows() {
  return {
    wide: makeGlow(96, "#ff5a1e", 0.5, 11),
    mid: makeGlow(52, "#ff7a24", 0.6, 8),
    core: makeGlow(28, "#ffb03a", 0.85, 6),
  };
}
