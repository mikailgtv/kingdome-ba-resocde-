import { bayer, clamp, hash2, makeRng, noise2 } from "../core/math";
import { mix, PixelBuffer, rgb } from "../core/pixel";
import type { Surface } from "../core/surface";
import { CRIMSON, GLOW, GOLD, LEAF_RAMPS, ROCK, ROOF, STONE, WOOD } from "./palette";

export interface Point {
  x: number;
  y: number;
}
export interface CastleAsset {
  surface: Surface;
  /** Only the glowing pixels, drawn over the graded castle so lamps stay bright at night. */
  emissive: Surface;
  width: number;
  height: number;
  windows: (Point & { w: number; h: number })[];
  flags: (Point & { length: number; size: number })[];
  torches: Point[];
  chimneys: Point[];
}

const OUT = rgb("#2b2231");
const SHADOW = rgb("#2a2340");

/** Common ashlar, shingles, banners and light anchors for all four tiers. */
export function castleWorkshop(W: number, H: number, seed: number) {
  const b = new PixelBuffer(W, H);
  const rng = makeRng(seed);
  const windows: CastleAsset["windows"] = [];
  const flags: CastleAsset["flags"] = [];
  const torches: Point[] = [];
  const G = H; // ground row (exclusive)

  const darken = (x: number, y: number, w: number, h: number, t: number) => {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) if (b.get(i, j)) b.set(i, j, mix(b.get(i, j), SHADOW, t));
  };

  /** Ashlar masonry; `round` shades it as a cylinder, `tone` shifts the ramp (depth). */
  const masonry = (x: number, y: number, w: number, h: number, round: boolean, tone = 0) => {
    for (let j = 0; j < h; j++) {
      const py = y + j;
      const row = Math.floor(py / 5);
      for (let i = 0; i < w; i++) {
        const px = x + i;
        const shifted = px + (row % 2) * 5 + Math.floor(hash2(row, 0, 2) * 4);
        const brick = Math.floor(shifted / 9);
        const u = i / Math.max(1, w - 1);
        const d = (bayer(px, py) - 0.5) * 0.12;
        let v = 4 + tone;
        if (round) {
          const s = u + d;
          v += s < 0.08 ? 0 : s < 0.4 ? 1 : s < 0.68 ? 0 : s < 0.86 ? -1 : -2;
        } else if (i === 0) v += 1;
        else if (i >= w - 2) v -= 1;
        const n = hash2(brick, row, 11);
        if (n > 0.84) v += 1;
        else if (n < 0.16) v -= 1;
        const mortarH = py % 5 === 4;
        const mortarV = shifted % 9 === 0;
        if (mortarH || mortarV) v -= 1;
        else if (py % 5 === 0 && n > 0.45) v += 0.5;
        // weathering near the ground
        if (noise2(px / 9, py / 7, 5) > 0.66) v -= bayer(px, py) > 0.45 ? 1 : 0;
        if (py > G - 16 && noise2(px / 5, py / 4, 8) > 0.45) v -= 1;
        b.set(px, py, STONE[clamp(Math.round(v), 0, 6)]);
      }
    }
    b.rect(x - 1, y, 1, h, OUT);
    b.rect(x + w, y, 1, h, OUT);
  };

  const merlons = (x: number, y: number, w: number, tone = 0) => {
    // corbelled parapet
    masonry(x - 2, y, w + 4, 7, false, tone);
    b.rect(x - 2, y, w + 4, 1, STONE[clamp(6 + tone, 0, 6)]);
    b.rect(x - 2, y + 6, w + 4, 1, STONE[clamp(1 + tone, 0, 6)]);
    for (let i = x; i < x + w; i += 6) b.rect(i, y + 7, 2, 3, STONE[clamp(2 + tone, 0, 6)]);
    const n = Math.floor((w + 4 + 4) / 9);
    const offset = Math.floor((w + 4 - (n * 9 - 4)) / 2);
    for (let k = 0; k < n; k++) {
      const mx = x - 2 + offset + k * 9;
      masonry(mx, y - 6, 5, 6, false, tone);
      b.rect(mx - 1, y - 7, 7, 1, OUT);
      b.rect(mx, y - 6, 5, 1, STONE[clamp(6 + tone, 0, 6)]);
    }
  };

  const shingle = (px: number, py: number, u: number, tone: number) => {
    const row = Math.floor(py / 4);
    const s = px + (row % 2) * 3;
    let v = u < 0.22 ? 4 : u < 0.5 ? 3 : u < 0.76 ? 2 : 1;
    if (py % 4 === 3) v -= 1;
    else if (s % 6 === 0) v -= 1;
    else if (py % 4 === 0 && u < 0.6) v += 1;
    if (hash2(Math.floor(s / 6), row, 17) > 0.86) v += u < 0.5 ? 1 : -1;
    return ROOF[clamp(v + tone, 0, 5)];
  };

  const finial = (cx: number, y: number) => {
    b.rect(cx, y - 8, 1, 9, OUT);
    b.disc(cx, y - 3, 1, GOLD[2]);
    b.set(cx - 1, y - 4, GOLD[3]);
  };

  const cone = (cx: number, baseY: number, half: number, height: number, tone = 0) => {
    for (let j = 0; j < height; j++) {
      const k = (j + 1) / height;
      const hw = Math.max(0, Math.round(half * Math.pow(k, 1.12) + (k > 0.9 ? (k - 0.9) * 30 : 0)));
      const py = baseY - height + j;
      for (let i = -hw; i <= hw; i++) b.set(cx + i, py, shingle(cx + i, py, (i + hw) / Math.max(1, hw * 2), tone));
      b.set(cx - hw - 1, py, OUT);
      b.set(cx + hw + 1, py, OUT);
    }
    b.rect(cx - half - 4, baseY, half * 2 + 9, 2, ROOF[0]);
    b.rect(cx - half - 3, baseY, half, 1, ROOF[4]);
    finial(cx, baseY - height);
  };

  const windowAt = (x: number, y: number, w: number, h: number) => {
    // stone frame + arch
    b.rect(x - 1, y, w + 2, h + 1, OUT);
    b.rect(x, y - 1, w, 1, OUT);
    b.rect(x - 1, y - 2, w + 2, 1, STONE[6]);
    b.rect(x - 2, y + h + 1, w + 4, 2, STONE[6]);
    b.rect(x - 1, y + h + 3, w + 3, 1, STONE[2]);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        if (j === 0 && (i === 0 || i === w - 1) && w > 2) continue;
        const t = j / h;
        b.set(x + i, y + j, GLOW[t > 0.65 ? 3 : t > 0.3 ? 2 : 1]);
      }
    if (w >= 4) {
      b.rect(x + Math.floor(w / 2), y, 1, h, WOOD[1]);
      b.rect(x, y + Math.floor(h * 0.45), w, 1, WOOD[1]);
    }
    windows.push({ x: x + w / 2, y: y + h / 2, w, h });
  };

  const slit = (x: number, y: number) => {
    b.rect(x, y, 2, 7, OUT);
    b.rect(x - 1, y + 2, 4, 1, OUT);
    b.rect(x - 1, y + 7, 4, 1, STONE[6]);
  };

  const flag = (x: number, y: number, pole: number, size: number) => {
    b.rect(x, y - pole, 1, pole, WOOD[1]);
    b.disc(x, y - pole - 1, 1, GOLD[2]);
    flags.push({ x: x + 1, y: y - pole + 1, length: size, size: Math.round(size * 0.5) });
  };

  const banner = (x: number, y: number, h: number) => {
    b.rect(x - 2, y - 2, 15, 2, WOOD[2]);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < 11; i++) {
        if (j > h - 6 && Math.abs(i - 5) < j - (h - 6)) continue;
        let c = CRIMSON[i < 3 ? 3 : i < 8 ? 2 : 1];
        if (i === 0 || i === 10) c = GOLD[1];
        b.set(x + i, y + j, c);
      }
    // emblem: a golden crowned oak leaf
    const ex = x + 5;
    const ey = y + Math.floor(h * 0.42);
    b.disc(ex, ey, 2, GOLD[2]);
    b.rect(ex, ey + 2, 1, 4, GOLD[2]);
    b.set(ex - 3, ey - 5, GOLD[3]);
    b.set(ex, ey - 6, GOLD[3]);
    b.set(ex + 3, ey - 5, GOLD[3]);
    b.rect(ex - 3, ey - 4, 7, 1, GOLD[2]);
  };

  const ivy = (cx: number, bottom: number, w: number, h: number) => {
    const ramp = LEAF_RAMPS.oak;
    for (let i = 0; i < w * h * 0.55; i++) {
      const u = rng.next() * 2 - 1;
      const v = rng.next() ** 1.7;
      if (Math.abs(u) > 1 - v * 0.8 + noise2(i / 9, 0, 3) * 0.3) continue;
      const x = Math.round(cx + (u * w) / 2);
      const y = Math.round(bottom - v * h);
      if (!b.get(x, y)) continue;
      const c = ramp[rng.int(1, 4)];
      b.set(x, y, c);
      b.set(x + 1, y, c);
      b.set(x, y + 1, ramp[0]);
    }
  };
  const gate = (gx: number) => {
    // Arched gate with voussoirs and warm hall beyond.
    const spring = G - 38;
    const R = 15;
    for (let y = spring - R - 5; y < G; y++)
      for (let x = gx - R - 5; x <= gx + R + 5; x++) {
        const dx = x - gx;
        const dy = Math.min(0, y - spring);
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > R + 4.5) continue;
        if (d > R) {
          const seg = y < spring ? Math.floor((Math.atan2(dy, dx) + Math.PI) * 4.5) : Math.floor(y / 6);
          b.set(x, y, d > R + 3.5 ? STONE[1] : STONE[seg % 2 ? 6 : 4]);
        } else {
          const glow = Math.hypot(dx * 1.2, y - G + 4);
          const v = glow + (bayer(x, y) - 0.5) * 6;
          b.set(x, y, v < 9 ? GLOW[1] : v < 15 ? GLOW[0] : v < 22 ? WOOD[1] : WOOD[0]);
        }
      }
    // raised portcullis
    for (let x = gx - 12; x <= gx + 12; x += 4) {
      const top = spring - Math.floor(Math.sqrt(R * R - (x - gx) ** 2));
      b.rect(x, top, 1, spring - top - 2, ROCK[2]);
      b.set(x, spring - 2, ROCK[4]);
    }
    for (const y of [spring - 10, spring - 4]) b.rect(gx - 13, y, 27, 1, ROCK[1]);
    windows.push({ x: gx, y: G - 12, w: 20, h: 20 });
    for (const x of [gx - R - 9, gx + R + 9]) {
      b.rect(x, G - 36, 2, 7, WOOD[1]);
      b.rect(x - 1, G - 37, 4, 2, ROCK[1]);
      torches.push({ x: x + 1, y: G - 39 });
    }
  };
  const chimneys: Point[] = [];
  const finish = (): CastleAsset => {
    const lamps = new PixelBuffer(W, H);
    const glowing = new Set(GLOW);
    b.data.forEach((c, i) => {
      if (glowing.has(c)) lamps.data[i] = c;
    });

    return { emissive: lamps.toSurface(), surface: b.toSurface(), width: W, height: H, windows, flags, torches, chimneys };
  };
  return { b, rng, G, windows, flags, torches, chimneys, masonry, merlons, cone, finial, shingle,
    windowAt, slit, flag, banner, darken, ivy, gate, finish };
}

/** The original Phase 02 royal castle. */
export function paintCastle(): CastleAsset {
  const { b, rng, G, chimneys, masonry, merlons, cone, finial, shingle, windowAt, slit,
    flag, banner, darken, ivy, gate, finish } = castleWorkshop(300, 210, 9);
  // ── rear towers ─────────────────────────────────────────────
  masonry(66, 92, 24, G - 92, true, -1);
  merlons(66, 92, 24, -1);
  cone(78, 84, 13, 30, -1);
  slit(77, 101);
  masonry(208, 82, 26, G - 82, true, -1);
  merlons(208, 82, 26, -1);
  cone(221, 74, 14, 36, -1);
  slit(220, 92);
  flag(221, 37, 14, 18);

  // great spire behind the keep
  masonry(160, 56, 30, G - 56, true, -1);
  merlons(160, 56, 30, -1);
  cone(175, 48, 17, 40);
  windowAt(172, 68, 5, 10);
  darken(160, 65, 30, 2, 0.3);
  flag(175, 0 + 9, 8, 26);

  // ── keep with a steep gable ────────────────────────────────
  masonry(100, 86, 72, G - 86, false, 0);
  const apexY = 46;
  const eaveY = 88;
  for (let y = apexY; y <= eaveY; y++) {
    const k = (y - apexY) / (eaveY - apexY);
    const half = Math.round(k * 42);
    for (let i = -half; i <= half; i++) b.set(136 + i, y, shingle(136 + i, y, i < 0 ? 0.35 : 0.68, 0));
    b.rect(136 - half - 2, y, 3, 1, ROOF[5]);
    b.rect(136 + half, y, 3, 1, ROOF[0]);
  }
  b.rect(92, eaveY + 1, 89, 2, ROOF[0]);
  darken(100, eaveY + 3, 72, 3, 0.35);
  finial(136, apexY);
  // dormer
  masonry(129, 66, 15, 15, false, 1);
  for (let j = 0; j < 9; j++) b.rect(136 - j - 1, 58 + j, j * 2 + 3, 1, j % 4 === 3 ? ROOF[1] : ROOF[3]);
  windowAt(134, 69, 5, 8);
  // chimney
  masonry(111, 52, 9, 24, false, -1);
  b.rect(109, 50, 13, 3, STONE[2]);
  chimneys.push({ x: 115, y: 48 });
  for (const x of [108, 122, 147, 160]) windowAt(x, 98, 4, 9);

  // ── curtain walls ──────────────────────────────────────────
  masonry(36, 138, 228, G - 138, false, 0);
  merlons(36, 138, 228);
  for (const x of [68, 84, 210, 226]) slit(x, 154);
  b.rect(36, 170, 228, 2, STONE[5]);
  b.rect(36, 172, 228, 1, STONE[2]);

  // ── flanking great towers ──────────────────────────────────
  const great = (x: number, w: number, top: number, roofH: number) => {
    darken(x + w, 146, 9, G - 146, 0.32);
    masonry(x, top, w, G - top, true, 0);
    masonry(x - 3, G - 20, w + 6, 20, true, -1);
    b.rect(x - 3, G - 21, w + 6, 1, STONE[5]);
    merlons(x, top, w);
    darken(x, top + 10, w, 2, 0.28);
    const cx = x + Math.floor(w / 2);
    cone(cx, top - 8, Math.floor(w / 2) - 1, roofH);
    windowAt(cx - 2, top + 18, 5, 11);
    windowAt(cx - 2, top + 46, 5, 9);
    slit(cx - 10, top + 34);
    slit(cx + 9, top + 62);
    flag(cx, top - 8 - roofH - 6, 10, 22);
  };
  great(20, 40, 104, 42);
  great(238, 42, 94, 48);

  // ── gatehouse ──────────────────────────────────────────────
  darken(175, 144, 10, G - 144, 0.3);
  masonry(116, 122, 48, G - 122, false, 1);
  merlons(116, 122, 48);
  for (const x of [102, 158]) {
    masonry(x, 116, 20, G - 116, true, 0);
    merlons(x, 116, 20);
    cone(x + 10, 108, 11, 28);
    windowAt(x + 8, 132, 4, 8);
    slit(x + 9, 156);
  }
  gate(140);
  const gx = 140;
  const R = 15;
  banner(gx - 5, 131, 20);
  banner(196, 147, 24);
  banner(91, 147, 24);
  ivy(26, G, 26, 64);
  ivy(78, G, 30, 30);
  ivy(188, G, 16, 46);
  ivy(276, G, 18, 34);
  for (let x = 12; x < 290; x += rng.int(3, 7)) {
    if (Math.abs(x - gx) < R + 4) continue;
    const r = rng.int(1, 3);
    b.disc(x, G - 2, r, ROCK[rng.int(1, 3)]);
    b.rect(x - 1, G - 2 - r, 2, 1, ROCK[4]);
  }

  return finish();
}
