import { hash2 } from "../core/math";
import { PixelBuffer, rgb, type Color } from "../core/pixel";
import type { Surface } from "../core/surface";
import type { EnemyClip, EnemyKind } from "../enemies/EnemyConfig";

/* ───────────────────────────── demonic palette ───────────────────────────── */

const INK = rgb("#0d0810");
/** Charred crimson hide, dark to lit. */
const HIDE = [rgb("#2a0f14"), rgb("#481a1c"), rgb("#6e2624"), rgb("#93372c"), rgb("#b5482f")];
/** Obsidian armour plates. */
const OBSIDIAN = [rgb("#120e18"), rgb("#221b2e"), rgb("#38304a"), rgb("#554b6b"), rgb("#7b6f92")];
/** Fiery cracks, horn and claw highlights. */
const EMBER = [rgb("#7d2410"), rgb("#c03c0e"), rgb("#ff6c1c"), rgb("#ffa32a"), rgb("#ffd85a"), rgb("#fff2a6")];
const BONE = [rgb("#3a2a2a"), rgb("#6b5145"), rgb("#a58a6c"), rgb("#e2cca0")];
const CINDER = [rgb("#1a141c"), rgb("#352a3a"), rgb("#4a3a52"), rgb("#6a5470"), rgb("#8a6f96")];
const EYE: Record<EnemyKind, number> = {
  imp: rgb("#ffb03a"),
  raider: rgb("#ff6b26"),
  brute: rgb("#ff2e46"),
  stalker: rgb("#ff7ad0"),
  warlock: rgb("#c084fc"),
  commander: rgb("#fff04a"),
  overlord: rgb("#ff2536"),
};
const RUNIC = [rgb("#3a1440"), rgb("#5c1f56"), rgb("#8a35a8"), rgb("#c084fc")];

export const ENEMY_FRAMES: Record<EnemyKind, { w: number; h: number; anchorX: number }> = {
  imp: { w: 36, h: 34, anchorX: 18 },
  raider: { w: 54, h: 60, anchorX: 27 },
  brute: { w: 76, h: 82, anchorX: 38 },
  stalker: { w: 42, h: 50, anchorX: 21 },
  warlock: { w: 44, h: 64, anchorX: 22 },
  commander: { w: 74, h: 92, anchorX: 37 },
  overlord: { w: 132, h: 138, anchorX: 66 },
};

export type EnemyCel = {
  right: Surface;
  left: Surface;
  emissiveRight: Surface;
  emissiveLeft: Surface;
};

export type EnemyAtlas = Record<EnemyKind, Record<EnemyClip, EnemyCel[]>>;

function flipBuf(src: PixelBuffer): PixelBuffer {
  const dst = new PixelBuffer(src.w, src.h);
  for (let y = 0; y < src.h; y++)
    for (let x = 0; x < src.w; x++) {
      const c = src.data[y * src.w + x];
      if (c) dst.set(src.w - 1 - x, y, c);
    }
  return dst;
}

/** Tapered, backward-curving horn. */
function horn(b: PixelBuffer, x0: number, y0: number, dir: number, len: number, curve = 0.55) {
  for (let i = 0; i < len; i++) {
    const t = i / len;
    const x = Math.round(x0 + dir * (i * 0.55 + t * t * len * curve));
    const y = Math.round(y0 - i * 1.15 + t * t * 2.2);
    const w = Math.max(1, Math.round(3 * (1 - t)));
    for (let k = 0; k <= w; k++) b.set(x + k * dir, y, k === 0 ? EMBER[0] : BONE[2 - Math.min(2, Math.floor(t * 3))]);
  }
}

/** Three-taloned claw. */
function claw(b: PixelBuffer, x0: number, y0: number, dir: number, len: number, tone: Color) {
  for (let t = -1; t <= 1; t++)
    for (let i = 0; i < len; i++) {
      const x = Math.round(x0 + dir * i);
      const y = Math.round(y0 + t * (1 + i * 0.35) - i * 0.35);
      b.set(x, y, i > len - 3 ? EMBER[3] : tone);
    }
}

/** Jagged molten crack burned across hide or armour, with a glowing emissive copy. */
function lavaVein(b: PixelBuffer, em: PixelBuffer, pts: [number, number][]) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let s = 0; s <= n; s++) {
      const x = Math.round(x0 + ((x1 - x0) * s) / n);
      const y = Math.round(y0 + ((y1 - y0) * s) / n);
      const flick = hash2(x, y, 71);
      b.set(x, y, flick > 0.72 ? EMBER[3] : flick > 0.3 ? EMBER[2] : EMBER[1]);
      b.set(x, y + 1, EMBER[0]);
      em.set(x, y, flick > 0.72 ? EMBER[4] : EMBER[2]);
    }
  }
}

function glowEyes(em: PixelBuffer, cells: [number, number][], colour: number) {
  for (const [x, y] of cells) {
    em.set(x, y, colour);
    em.set(x, y + 1, colour);
  }
}

function finish(b: PixelBuffer, em: PixelBuffer): EnemyCel {
  b.outline(INK);
  em.data.forEach((c, i) => { if (c) b.data[i] = c; });
  return { right: b.toSurface(), left: flipBuf(b).toSurface(), emissiveRight: em.toSurface(), emissiveLeft: flipBuf(em).toSurface() };
}

/* ─────────────────────────────── Ash Imp ─────────────────────────────── */

function paintImp(clip: EnemyClip, f: number): EnemyCel {
  const { w, h, anchorX: cx } = ENEMY_FRAMES.imp;
  const b = new PixelBuffer(w, h);
  const em = new PixelBuffer(w, h);
  const G = h - 1;
  const hop = clip === "march" ? [0, -2, 0, -1][f % 4] : 0;
  const lunge = clip === "attack" ? [-3, -5, 6, 2][f % 4] : 0;
  const sink = clip === "die" ? f * 5 + 3 : 0;
  const y0 = G - 21 + hop + sink;

  const stride = clip === "march" ? [-3, 0, 3, 0][f % 4] : clip === "attack" ? 2 : 0;
  b.line(cx - 3, G - 11, cx - 4 - stride, G - 5, HIDE[1], 3);
  b.line(cx - 4 - stride, G - 5, cx - 3 - stride, G - 1, HIDE[0], 2);
  b.line(cx + 3, G - 11, cx + 3 + stride, G - 5, HIDE[2], 3);
  b.line(cx + 3 + stride, G - 5, cx + 4 + stride, G - 1, HIDE[1], 2);
  claw(b, cx - 4 - stride, G - 1, -1, 3, HIDE[0]);
  claw(b, cx + 4 + stride, G - 1, 1, 3, HIDE[1]);

  b.disc(cx, y0 + 6, 6, HIDE[1]);
  b.disc(cx - 1, y0 + 5, 5, HIDE[2]);
  b.rect(cx - 4, y0 + 9, 9, 3, HIDE[0]);
  for (let i = 0; i < 4; i++) b.set(cx - 4 + i * 3, y0 + 2 - (i % 2), EMBER[0]);
  lavaVein(b, em, [[cx - 2, y0 + 4], [cx + 1, y0 + 6], [cx + 3, y0 + 8]]);

  b.line(cx - 6, y0 + 3, cx - 10, y0 + 7 - (f % 2), HIDE[0], 2);
  b.line(cx + 6, y0 + 3, cx + 10, y0 + 7, HIDE[1], 2);

  b.disc(cx + 1, y0 - 2, 5, HIDE[2]);
  b.rect(cx - 2, y0 - 1, 7, 4, HIDE[1]);
  horn(b, cx - 3, y0 - 5, -1, 7, 0.8);
  horn(b, cx + 5, y0 - 5, 1, 7, 0.8);
  b.line(cx - 5, y0 - 1, cx - 8, y0 - 4, HIDE[3], 2);
  b.line(cx + 7, y0 - 1, cx + 10, y0 - 4, HIDE[3], 2);
  if (clip === "attack" || clip === "emerge") {
    b.rect(cx + 2, y0 + 1, 5, 3, INK);
    for (let i = 0; i < 3; i++) b.set(cx + 3 + i, y0 + 1, BONE[3]);
    em.rect(cx + 3, y0 + 2, 3, 1, EMBER[3]);
  } else b.rect(cx + 2, y0 + 2, 4, 1, INK);
  glowEyes(em, [[cx + 2, y0 - 3]], EYE.imp);

  const armY = y0 + 6 + (clip === "attack" ? 0 : 1);
  if (clip === "emerge") {
    b.line(cx - 4, y0 + 8, cx - 8, y0 - 4, HIDE[2], 3);
    b.line(cx + 5, y0 + 8, cx + 9, y0 - 3, HIDE[2], 3);
    claw(b, cx - 9, y0 - 6, -1, 5, HIDE[3]);
    claw(b, cx + 8, y0 - 5, 1, 5, HIDE[3]);
  } else if (clip === "die") {
    b.line(cx - 4, y0 + 8, cx - 8, y0 + 12, HIDE[1], 3);
    b.line(cx + 5, y0 + 8, cx + 9, y0 + 11, HIDE[1], 3);
  } else {
    b.line(cx - 3, armY, cx - 8 + lunge, armY + 2, HIDE[2], 3);
    b.line(cx + 4, armY, cx + 9 + lunge, armY + 1, HIDE[2], 3);
    claw(b, cx - 9 + lunge, armY + 1, -1, 4, HIDE[3]);
    claw(b, cx + 10 + lunge, armY, 1, 4, HIDE[3]);
  }
  return finish(b, em);
}

/* ────────────────────────────── Hell Raider ────────────────────────────── */

function paintRaider(clip: EnemyClip, f: number): EnemyCel {
  const { w, h, anchorX: cx } = ENEMY_FRAMES.raider;
  const b = new PixelBuffer(w, h);
  const em = new PixelBuffer(w, h);
  const G = h - 1;
  const stride = clip === "march" ? [-4, 0, 4, 0][f % 4] : clip === "attack" ? 2 : 0;
  const swing = clip === "attack" ? [-7, -9, 10, 3][f % 4] : 0;
  const sink = clip === "die" ? f * 6 + 3 : 0;
  const bob = clip === "march" && f % 2 ? -1 : 0;
  const y0 = G - 40 + bob + sink;

  b.line(cx - 4, G - 19, cx - 6 - stride, G - 6, HIDE[1], 4);
  b.line(cx - 6 - stride, G - 6, cx - 5 - stride, G - 1, HIDE[0], 3);
  b.line(cx + 4, G - 19, cx + 5 + stride, G - 6, HIDE[2], 4);
  b.line(cx + 5 + stride, G - 6, cx + 6 + stride, G - 1, HIDE[1], 3);
  claw(b, cx - 6 - stride, G - 1, -1, 4, HIDE[0]);
  claw(b, cx + 6 + stride, G - 1, 1, 4, HIDE[1]);

  const tail = Math.sin(f * 1.6) * 3;
  b.line(cx - 8, y0 + 12, cx - 15, y0 + 6 + tail, HIDE[1], 3);
  b.set(cx - 16, y0 + 5 + tail, EMBER[2]);
  b.set(cx - 16, y0 + 6 + tail, EMBER[2]);

  b.rect(cx - 8, y0 + 2, 17, 16, HIDE[1]);
  b.rect(cx - 7, y0 + 3, 14, 12, HIDE[2]);
  b.rect(cx - 9, y0, 19, 6, OBSIDIAN[1]);
  b.rect(cx - 8, y0 + 1, 16, 3, OBSIDIAN[2]);
  b.disc(cx - 8, y0 + 2, 5, OBSIDIAN[2]);
  b.disc(cx + 9, y0 + 2, 5, OBSIDIAN[2]);
  b.disc(cx - 8, y0 + 1, 3, OBSIDIAN[3]);
  for (const s of [-1, 1]) {
    b.line(cx + s * 10, y0 - 1, cx + s * 13, y0 - 6, OBSIDIAN[4], 2);
    b.set(cx + s * 13, y0 - 6, EMBER[2]);
  }
  lavaVein(b, em, [[cx - 2, y0 + 5], [cx + 1, y0 + 8], [cx - 1, y0 + 12]]);
  lavaVein(b, em, [[cx + 4, y0 + 6], [cx + 6, y0 + 10]]);
  b.rect(cx - 2, y0 + 16, 5, 2, OBSIDIAN[1]);

  b.disc(cx + 1, y0 - 6, 6, HIDE[2]);
  b.rect(cx - 3, y0 - 4, 9, 5, HIDE[1]);
  horn(b, cx - 4, y0 - 9, -1, 12, 0.95);
  horn(b, cx + 6, y0 - 9, 1, 12, 0.95);
  b.rect(cx - 1, y0 - 12, 5, 3, OBSIDIAN[2]);
  if (clip === "attack" || clip === "emerge") {
    b.rect(cx + 1, y0 - 3, 7, 4, INK);
    for (let i = 0; i < 4; i++) b.set(cx + 2 + i, y0 - 3, BONE[3]);
    em.rect(cx + 2, y0 - 2, 5, 1, EMBER[3]);
  } else b.rect(cx + 2, y0 - 2, 5, 1, INK);
  glowEyes(em, [[cx + 2, y0 - 8]], EYE.raider);

  if (clip === "emerge") {
    b.line(cx - 6, y0 + 12, cx - 12, y0 - 6, HIDE[2], 4);
    b.line(cx + 7, y0 + 12, cx + 13, y0 - 5, HIDE[2], 4);
    claw(b, cx - 13, y0 - 8, -1, 6, HIDE[3]);
    claw(b, cx + 12, y0 - 7, 1, 6, HIDE[3]);
  } else if (clip === "die") {
    b.line(cx - 6, y0 + 12, cx - 11, y0 + 20, HIDE[1], 4);
    b.line(cx + 7, y0 + 12, cx + 12, y0 + 18, HIDE[1], 4);
  } else {
    b.line(cx - 6, y0 + 6, cx - 11 + Math.round(swing * 0.4), y0 + 14, HIDE[2], 4);
    b.line(cx + 7, y0 + 6, cx + 13 + swing, y0 + 12 + Math.round(swing * 0.5), HIDE[2], 4);
    claw(b, cx - 12 + Math.round(swing * 0.4), y0 + 14, -1, 5, HIDE[3]);
    claw(b, cx + 14 + swing, y0 + 12 + Math.round(swing * 0.5), 1, 5, HIDE[3]);
  }
  return finish(b, em);
}

/* ───────────────────────────── Infernal Brute ───────────────────────────── */

function paintBrute(clip: EnemyClip, f: number): EnemyCel {
  const { w, h, anchorX: cx } = ENEMY_FRAMES.brute;
  const b = new PixelBuffer(w, h);
  const em = new PixelBuffer(w, h);
  const G = h - 1;
  const stride = clip === "march" ? [-5, 0, 5, 0][f % 4] : clip === "attack" ? 3 : 0;
  const raise = clip === "attack" ? [-10, -16, 14, 4][f % 4] : 0;
  const sink = clip === "die" ? f * 8 + 4 : 0;
  const y0 = G - 56 + sink;

  b.rect(cx - 13 + Math.round(stride * 0.6), G - 26, 11, 25, OBSIDIAN[1]);
  b.rect(cx - 12 + Math.round(stride * 0.6), G - 24, 5, 21, OBSIDIAN[2]);
  b.rect(cx + 3 + Math.round(stride * 0.6), G - 26, 11, 25, OBSIDIAN[1]);
  b.rect(cx + 4 + Math.round(stride * 0.6), G - 24, 5, 21, OBSIDIAN[2]);
  b.rect(cx - 15 + Math.round(stride * 0.6), G - 4, 14, 4, OBSIDIAN[0]);
  b.rect(cx + 2 + Math.round(stride * 0.6), G - 4, 14, 4, OBSIDIAN[0]);
  for (const s of [-1, 1]) b.set(cx + s * 9 + Math.round(stride * 0.6), G - 2, EMBER[2]);

  b.line(cx - 12, y0 + 22, cx - 24, y0 + 12 + Math.sin(f * 1.3) * 4, HIDE[1], 4);
  b.line(cx - 22, y0 + 14, cx - 27, y0 + 9, OBSIDIAN[2], 2);
  b.set(cx - 28, y0 + 8, EMBER[3]);

  b.rect(cx - 16, y0 + 2, 33, 26, HIDE[1]);
  b.rect(cx - 15, y0 + 4, 30, 20, HIDE[2]);
  b.rect(cx - 18, y0 - 2, 37, 10, OBSIDIAN[1]);
  b.rect(cx - 16, y0 - 1, 32, 5, OBSIDIAN[2]);
  b.rect(cx - 17, y0 + 22, 35, 5, OBSIDIAN[0]);
  b.rect(cx - 10, y0 + 24, 21, 3, EMBER[0]);
  for (const s of [-1, 1]) {
    b.disc(cx + s * 15, y0 + 3, 8, OBSIDIAN[2]);
    b.disc(cx + s * 15, y0 + 1, 5, OBSIDIAN[3]);
    b.line(cx + s * 18, y0 - 1, cx + s * 24, y0 - 10, OBSIDIAN[4], 3);
    b.set(cx + s * 24, y0 - 10, EMBER[3]);
    b.line(cx + s * 20, y0 - 3, cx + s * 22, y0 - 8, EMBER[2]);
  }
  lavaVein(b, em, [[cx - 6, y0 + 6], [cx - 1, y0 + 11], [cx + 3, y0 + 8], [cx + 6, y0 + 14]]);
  lavaVein(b, em, [[cx - 10, y0 + 14], [cx - 4, y0 + 18], [cx + 2, y0 + 16], [cx + 8, y0 + 21]]);
  lavaVein(b, em, [[cx + 9, y0 + 5], [cx + 12, y0 + 12]]);

  b.disc(cx + 2, y0 - 8, 8, HIDE[2]);
  b.rect(cx - 4, y0 - 6, 13, 7, HIDE[1]);
  horn(b, cx - 6, y0 - 13, -1, 17, 1.15);
  horn(b, cx + 9, y0 - 13, 1, 17, 1.15);
  b.rect(cx - 2, y0 - 18, 9, 4, OBSIDIAN[2]);
  b.rect(cx - 1, y0 - 21, 6, 3, EMBER[1]);
  em.rect(cx - 1, y0 - 20, 6, 1, EMBER[3]);
  if (clip === "attack" || clip === "emerge") {
    b.rect(cx - 1, y0 - 4, 11, 5, INK);
    for (let i = 0; i < 5; i++) b.set(cx + i, y0 - 4, BONE[3]);
    em.rect(cx, y0 - 3, 8, 1, EMBER[3]);
  } else b.rect(cx, y0 - 3, 8, 1, INK);
  glowEyes(em, [[cx + 1, y0 - 10]], EYE.brute);

  if (clip === "emerge") {
    b.line(cx - 14, y0 + 10, cx - 24, y0 - 12, HIDE[2], 6);
    b.line(cx + 15, y0 + 10, cx + 25, y0 - 10, HIDE[2], 6);
    claw(b, cx - 25, y0 - 16, -1, 9, HIDE[4]);
    claw(b, cx + 24, y0 - 14, 1, 9, HIDE[4]);
  } else if (clip === "attack") {
    b.line(cx - 14, y0 + 6, cx - 22 + Math.round(raise * 0.4), y0 - 14 + raise, HIDE[2], 6);
    b.line(cx + 15, y0 + 6, cx + 23 - Math.round(raise * 0.4), y0 - 14 + raise, HIDE[2], 6);
    claw(b, cx - 22 + Math.round(raise * 0.4), y0 - 18 + raise, -1, 9, HIDE[4]);
    claw(b, cx + 23 - Math.round(raise * 0.4), y0 - 18 + raise, 1, 9, HIDE[4]);
  } else if (clip === "die") {
    b.line(cx - 14, y0 + 10, cx - 20, y0 + 26, HIDE[1], 6);
    b.line(cx + 15, y0 + 10, cx + 21, y0 + 24, HIDE[1], 6);
  } else {
    b.line(cx - 14, y0 + 8, cx - 21, y0 + 22, HIDE[2], 6);
    b.line(cx + 15, y0 + 8, cx + 22, y0 + 22, HIDE[2], 6);
    claw(b, cx - 22, y0 + 22, -1, 8, HIDE[4]);
    claw(b, cx + 23, y0 + 22, 1, 8, HIDE[4]);
  }
  return finish(b, em);
}

/* ─────────────────────────── Cinder Stalker ────────────────────────────── */

function paintStalker(clip: EnemyClip, f: number): EnemyCel {
  const { w, h, anchorX: cx } = ENEMY_FRAMES.stalker;
  const b = new PixelBuffer(w, h);
  const em = new PixelBuffer(w, h);
  const G = h - 1;
  const stride = clip === "march" ? [-5, 0, 5, 0][f % 4] : clip === "attack" ? 3 : 0;
  const lunge = clip === "attack" ? [-4, -6, 9, 2][f % 4] : 0;
  const sink = clip === "die" ? f * 6 + 3 : 0;
  const crouch = clip === "emerge" ? 4 : 0;
  const y0 = G - 30 + sink - crouch;

  // Long lean legs and over-long arms give the stalker its distinctive silhouette.
  b.line(cx - 3, G - 14, cx - 5 - stride, G - 4, CINDER[1], 2);
  b.line(cx - 5 - stride, G - 4, cx - 4 - stride, G - 1, CINDER[0], 2);
  b.line(cx + 3, G - 14, cx + 4 + stride, G - 4, CINDER[2], 2);
  b.line(cx + 4 + stride, G - 4, cx + 5 + stride, G - 1, CINDER[1], 2);
  claw(b, cx - 5 - stride, G - 1, -1, 3, CINDER[0]);
  claw(b, cx + 5 + stride, G - 1, 1, 3, CINDER[1]);

  // Thin dark torso
  b.rect(cx - 6, y0 + 2, 13, 16, CINDER[1]);
  b.rect(cx - 5, y0 + 3, 11, 12, CINDER[2]);
  lavaVein(b, em, [[cx - 1, y0 + 4], [cx + 1, y0 + 8], [cx - 1, y0 + 12]]);
  b.rect(cx - 3, y0 + 16, 7, 2, CINDER[0]);

  // Narrow head with swept-back crown of small horns
  b.disc(cx + 1, y0 - 4, 5, CINDER[2]);
  b.rect(cx - 2, y0 - 3, 7, 4, CINDER[1]);
  horn(b, cx - 4, y0 - 7, -1, 6, 0.5);
  horn(b, cx + 6, y0 - 7, 1, 6, 0.5);
  if (clip === "attack" || clip === "emerge" || clip === "roar") {
    b.rect(cx + 1, y0 - 1, 6, 3, INK);
    for (let i = 0; i < 3; i++) b.set(cx + 2 + i, y0 - 1, BONE[3]);
    em.rect(cx + 2, y0, 4, 1, EMBER[3]);
  } else b.rect(cx + 1, y0, 5, 1, INK);
  glowEyes(em, [[cx + 2, y0 - 5]], EYE.stalker);

  // Elongated reaching arms
  const armY = y0 + 6;
  if (clip === "emerge") {
    b.line(cx - 5, y0 + 8, cx - 11, y0 - 4, CINDER[2], 3);
    b.line(cx + 5, y0 + 8, cx + 11, y0 - 4, CINDER[2], 3);
    claw(b, cx - 12, y0 - 6, -1, 6, CINDER[3]);
    claw(b, cx + 11, y0 - 6, 1, 6, CINDER[3]);
  } else if (clip === "die") {
    b.line(cx - 5, y0 + 8, cx - 9, y0 + 14, CINDER[1], 3);
    b.line(cx + 5, y0 + 8, cx + 10, y0 + 13, CINDER[1], 3);
  } else {
    b.line(cx - 4, armY, cx - 12 + lunge, armY + 3, CINDER[2], 3);
    b.line(cx + 4, armY, cx + 12 + lunge, armY + 2, CINDER[2], 3);
    claw(b, cx - 13 + lunge, armY + 2, -1, 6, CINDER[3]);
    claw(b, cx + 13 + lunge, armY + 1, 1, 6, CINDER[3]);
  }
  return finish(b, em);
}

/* ─────────────────────────── Infernal Commander ────────────────────────── */

function paintCommander(clip: EnemyClip, f: number): EnemyCel {
  const { w, h, anchorX: cx } = ENEMY_FRAMES.commander;
  const b = new PixelBuffer(w, h);
  const em = new PixelBuffer(w, h);
  const G = h - 1;
  const stride = clip === "march" ? [-6, 0, 6, 0][f % 4] : clip === "attack" ? 4 : 0;
  const raise = clip === "attack" || clip === "roar" ? [-12, -20, 16, 5][f % 4] : 0;
  const sink = clip === "die" ? f * 8 + 4 : 0;
  const roarOpen = clip === "roar" ? Math.abs(((f % 2) * 2) - 1) * 4 : 0;
  const y0 = G - 64 + sink;

  // Heavy volcanic greaves
  b.rect(cx - 16 + Math.round(stride * 0.6), G - 30, 14, 29, OBSIDIAN[1]);
  b.rect(cx - 15 + Math.round(stride * 0.6), G - 28, 6, 25, OBSIDIAN[2]);
  b.rect(cx + 3 + Math.round(stride * 0.6), G - 30, 14, 29, OBSIDIAN[1]);
  b.rect(cx + 4 + Math.round(stride * 0.6), G - 28, 6, 25, OBSIDIAN[2]);
  for (const s of [-1, 1]) b.set(cx + s * 10 + Math.round(stride * 0.6), G - 2, EMBER[2]);

  // Muscular obsidian-plated body
  b.rect(cx - 20, y0 + 2, 41, 32, HIDE[1]);
  b.rect(cx - 19, y0 + 4, 38, 24, HIDE[2]);
  b.rect(cx - 22, y0 - 4, 45, 12, OBSIDIAN[1]);
  b.rect(cx - 20, y0 - 3, 40, 6, OBSIDIAN[2]);
  b.rect(cx - 21, y0 + 28, 43, 6, OBSIDIAN[0]);

  // Glowing chest core — the commander's signature
  b.disc(cx + 1, y0 + 12, 7, OBSIDIAN[2]);
  b.disc(cx + 1, y0 + 12, 5, EMBER[2]);
  em.disc(cx + 1, y0 + 12, 4, EYE.commander);
  b.disc(cx + 1, y0 + 12, 3, EMBER[4]);
  for (const s of [-1, 1]) {
    b.disc(cx + s * 17, y0 + 4, 9, OBSIDIAN[2]);
    b.disc(cx + s * 17, y0 + 2, 6, OBSIDIAN[3]);
    b.line(cx + s * 20, y0 - 1, cx + s * 28, y0 - 12, OBSIDIAN[4], 3);
    b.set(cx + s * 28, y0 - 12, EMBER[3]);
  }
  lavaVein(b, em, [[cx - 8, y0 + 6], [cx - 2, y0 + 12], [cx + 4, y0 + 8]]);
  lavaVein(b, em, [[cx + 6, y0 + 14], [cx + 10, y0 + 20], [cx + 6, y0 + 26]]);
  lavaVein(b, em, [[cx - 12, y0 + 16], [cx - 6, y0 + 22]]);

  // Head with a crown of great horns
  b.disc(cx + 2, y0 - 10, 9, HIDE[2]);
  b.rect(cx - 5, y0 - 8, 15, 7, HIDE[1]);
  horn(b, cx - 8, y0 - 16, -1, 20, 1.3);
  horn(b, cx + 11, y0 - 16, 1, 20, 1.3);
  b.rect(cx - 3, y0 - 24, 11, 5, OBSIDIAN[2]);
  for (let i = -1; i <= 1; i++) b.line(cx + i * 4, y0 - 24, cx + i * 5, y0 - 32, OBSIDIAN[3], 2);
  // Jaw
  if (clip === "attack" || clip === "emerge" || clip === "roar") {
    b.rect(cx, y0 - 5 + (clip === "roar" ? -roarOpen : 0), 13, 5 + roarOpen, INK);
    for (let i = 0; i < 5; i++) b.set(cx + 1 + i, y0 - 5 + (clip === "roar" ? -roarOpen : 0), BONE[3]);
    em.rect(cx + 2, y0 - 4, 9, 1, EMBER[3]);
  } else b.rect(cx + 1, y0 - 4, 10, 1, INK);
  glowEyes(em, [[cx + 2, y0 - 12], [cx + 6, y0 - 12]], EYE.commander);

  // Arms — raised in a war-cry on emerge / roar
  if (clip === "emerge" || clip === "roar") {
    b.line(cx - 16, y0 + 10, cx - 28, y0 - 18 + raise, HIDE[2], 7);
    b.line(cx + 17, y0 + 10, cx + 29, y0 - 18 + raise, HIDE[2], 7);
    claw(b, cx - 29, y0 - 22 + raise, -1, 10, HIDE[4]);
    claw(b, cx + 28, y0 - 22 + raise, 1, 10, HIDE[4]);
    // Radiating command aura
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + f * 0.4;
      em.set(cx + 1 + Math.round(Math.cos(a) * 16), y0 + 12 + Math.round(Math.sin(a) * 12), EYE.commander);
    }
  } else if (clip === "attack") {
    b.line(cx - 16, y0 + 6, cx - 26 + Math.round(raise * 0.4), y0 - 16 + raise, HIDE[2], 7);
    b.line(cx + 17, y0 + 6, cx + 27 - Math.round(raise * 0.4), y0 - 16 + raise, HIDE[2], 7);
    claw(b, cx - 27 + Math.round(raise * 0.4), y0 - 20 + raise, -1, 10, HIDE[4]);
    claw(b, cx + 28 - Math.round(raise * 0.4), y0 - 20 + raise, 1, 10, HIDE[4]);
  } else if (clip === "die") {
    b.line(cx - 16, y0 + 10, cx - 24, y0 + 30, HIDE[1], 7);
    b.line(cx + 17, y0 + 10, cx + 25, y0 + 28, HIDE[1], 7);
  } else {
    b.line(cx - 16, y0 + 9, cx - 24, y0 + 26, HIDE[2], 7);
    b.line(cx + 17, y0 + 9, cx + 25, y0 + 26, HIDE[2], 7);
    claw(b, cx - 25, y0 + 26, -1, 9, HIDE[4]);
    claw(b, cx + 26, y0 + 26, 1, 9, HIDE[4]);
  }
  return finish(b, em);
}

/* ─────────────────────────────  Abyssal Warlock  ───────────────────────────── */

function paintWarlock(clip: EnemyClip, f: number): EnemyCel {
  const { w, h, anchorX: cx } = ENEMY_FRAMES.warlock;
  const b = new PixelBuffer(w, h);
  const em = new PixelBuffer(w, h);
  const G = h - 1;
  const sway = clip === "march" ? [-2, 0, 2, 0][f % 4] : clip === "die" ? f * 6 : 0;
  const cast = clip === "attack" || clip === "roar";
  const raise = cast ? [-10, -16, 18, 6][f % 4] : 0;
  const sink = clip === "die" ? f * 10 + 3 : 0;
  const y0 = G - 52 + sink;

  // Tattered hooded robe, floating slightly above the ground
  b.rect(cx - 12 + sway, y0 + 18, 24, 26, RUNIC[0]);
  b.rect(cx - 10 + sway, y0 + 20, 16, 22, RUNIC[1]);
  b.rect(cx - 12 + sway, G - 6, 24, 4, RUNIC[0]);
  b.rect(cx - 9 + sway, y0 + 34, 18, 10, RUNIC[0]); // ragged hem
  // Hood: tall pointed cowl
  b.rect(cx - 9 + sway, y0 + 2, 18, 18, RUNIC[1]);
  b.rect(cx - 6 + sway, y0 - 6, 12, 10, RUNIC[1]);
  b.rect(cx - 5 + sway, y0 - 10, 10, 5, RUNIC[2]); // hood tip
  b.rect(cx - 4 + sway, y0 + 8, 8, 8, rgb("#0d0810")); // hollow face void
  em.set(cx - 3 + sway, y0 + 11, EYE.warlock);
  em.set(cx + 2 + sway, y0 + 11, EYE.warlock);
  // Glowing rune sigils stitched down the robe
  for (let i = 0; i < 3; i++) {
    const ry = y0 + 22 + i * 6;
    em.set(cx - 2 + sway, ry, clip === "die" ? RUNIC[1] : RUNIC[3]);
    em.set(cx + 1 + sway, ry + 2, clip === "die" ? RUNIC[1] : RUNIC[3]);
    em.set(cx - 5 + sway, ry + 3, clip === "die" ? RUNIC[1] : RUNIC[2]);
  }
  // Staff with a floating ember crystal; raised high while casting
  const staffX = cx + 13 + sway;
  const tipY = y0 + 2 - Math.round(raise * 0.6);
  b.line(staffX, y0 + 40, staffX, tipY, HIDE[1], 3);
  em.disc(staffX, tipY - 3, cast ? 4 : 3, EYE.warlock);
  em.set(staffX + 1, tipY - 6, EMBER[5]);
  // Casting pose: free claw raised, rune circle under feet while channeling
  if (cast) {
    b.line(cx - 12, y0 + 20, cx - 20 + Math.round(raise * 0.3), y0 + 4 + raise, RUNIC[1], 4);
    claw(b, cx - 21 + Math.round(raise * 0.3), y0 + raise, -1, 7, BONE[3]);
    if (clip === "attack") {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + f * 0.6;
        em.set(cx + Math.round(Math.cos(a) * 16), G - 4 + Math.round(Math.sin(a) * 4), RUNIC[3]);
      }
    }
  } else {
    b.line(cx - 11, y0 + 22, cx - 15 + sway, y0 + 40, RUNIC[1], 4);
    claw(b, cx - 16 + sway, y0 + 44, -1, 6, BONE[3]);
  }
  // Idle hover: faint under-shadow embers (dies out on death)
  if (clip !== "die" && f % 2 === 0) em.set(cx + 5 + sway, G - 2, EMBER[2]);
  return finish(b, em);
}

/* ─────────────────────────────  The Abyssal Overlord  ───────────────────────────── */

function paintOverlord(clip: EnemyClip, f: number): EnemyCel {
  const { w, h, anchorX: cx } = ENEMY_FRAMES.overlord;
  const b = new PixelBuffer(w, h);
  const em = new PixelBuffer(w, h);
  const G = h - 1;
  const stride = clip === "march" ? [-8, 0, 8, 0][f % 4] : clip === "attack" ? 6 : 0;
  const raise = clip === "attack" || clip === "roar" ? [-18, -30, 26, 8][f % 4] : 0;
  const sink = clip === "die" ? f * 14 + 6 : 0;
  const roarOpen = clip === "roar" ? Math.abs(((f % 2) * 2) - 1) * 6 : 0;
  const y0 = G - 104 + sink;

  // Colossal obsidian legs with molten knee seams
  b.rect(cx - 34 + Math.round(stride * 0.6), G - 52, 28, 51, OBSIDIAN[0]);
  b.rect(cx - 31 + Math.round(stride * 0.6), G - 48, 18, 45, OBSIDIAN[1]);
  b.rect(cx + 8 + Math.round(stride * 0.6), G - 52, 28, 51, OBSIDIAN[0]);
  b.rect(cx + 11 + Math.round(stride * 0.6), G - 48, 18, 45, OBSIDIAN[1]);
  b.rect(cx - 30 + Math.round(stride * 0.6), G - 30, 20, 4, EMBER[2]);
  b.rect(cx + 12 + Math.round(stride * 0.6), G - 30, 20, 4, EMBER[2]);
  // Broad slab pauldrons and torso
  b.rect(cx - 40, y0 + 26, 80, 34, OBSIDIAN[0]);
  b.rect(cx - 34, y0 + 30, 68, 26, OBSIDIAN[1]);
  b.rect(cx - 48, y0 + 22, 22, 20, OBSIDIAN[1]);
  b.rect(cx + 26, y0 + 22, 22, 20, OBSIDIAN[1]);
  // Lava cracks across the chest and arms
  b.line(cx - 30, y0 + 34, cx - 12, y0 + 44, EMBER[2], 2);
  b.line(cx + 12, y0 + 36, cx + 30, y0 + 46, EMBER[2], 2);
  b.line(cx - 44, y0 + 30, cx - 40, y0 + 48, EMBER[1], 2);
  b.line(cx + 44, y0 + 30, cx + 40, y0 + 48, EMBER[1], 2);
  // The molten chest core: brighter and larger as phases deepen (f doubles as phase hint)
  const coreR = clip === "die" ? 4 : 7 + (f % 4 >= 2 ? 2 : 0);
  em.disc(cx, y0 + 42, coreR, EMBER[3]);
  em.disc(cx, y0 + 42, Math.max(2, coreR - 3), EMBER[5]);
  em.set(cx - coreR - 1, y0 + 42, EMBER[2]);
  em.set(cx + coreR + 1, y0 + 42, EMBER[2]);
  // Massive horned head with crown-like crest
  b.rect(cx - 16, y0 + 2, 32, 24, OBSIDIAN[1]);
  b.rect(cx - 12, y0 + 6, 24, 14, OBSIDIAN[2]);
  b.rect(cx - 14, y0 - 6, 8, 10, OBSIDIAN[1]); // crown spikes
  b.rect(cx - 4, y0 - 12, 8, 16, OBSIDIAN[1]);
  b.rect(cx + 6, y0 - 6, 8, 10, OBSIDIAN[1]);
  em.rect(cx - 9, y0 + 10 + Math.round(roarOpen * 0.4), 6, 2, EYE.overlord);
  em.rect(cx + 3, y0 + 10 + Math.round(roarOpen * 0.4), 6, 2, EYE.overlord);
  if (roarOpen) {
    b.rect(cx - 7, y0 + 18, 14, 4 + roarOpen, rgb("#0d0810"));
    em.rect(cx - 5, y0 + 19, 10, roarOpen, EMBER[3]);
  }
  // Crown horns sweeping out
  b.line(cx - 16, y0 + 2, cx - 44, y0 - 18, BONE[1], 5);
  b.line(cx + 16, y0 + 2, cx + 44, y0 - 18, BONE[1], 5);
  b.line(cx - 44, y0 - 18, cx - 50, y0 - 30, BONE[2], 4);
  b.line(cx + 44, y0 - 18, cx + 50, y0 - 30, BONE[2], 4);
  // Heavy claws: smashing down on attack, raised on roar
  const armY = clip === "attack" ? y0 + 44 + raise : y0 + 44;
  b.line(cx - 38, y0 + 30, cx - 48 + Math.round(raise * 0.3), armY, OBSIDIAN[1], 8);
  b.line(cx + 38, y0 + 30, cx + 48 - Math.round(raise * 0.3), armY, OBSIDIAN[1], 8);
  claw(b, cx - 50 + Math.round(raise * 0.3), armY + 6, -1, 16, BONE[2]);
  claw(b, cx + 50 - Math.round(raise * 0.3), armY + 6, 1, 16, BONE[2]);
  // Armor breaking: phase 3 f%4>=3 loses shoulder plates and leaks smoke-holes
  if (clip !== "die" && f % 4 === 3) {
    b.rect(cx - 48, y0 + 22, 8, 8, OBSIDIAN[0]);
    b.rect(cx + 40, y0 + 22, 8, 8, OBSIDIAN[0]);
    em.set(cx - 44, y0 + 20, EMBER[2]);
    em.set(cx + 44, y0 + 20, EMBER[2]);
  }
  // Smoke and embers bleeding off the silhouette
  if (clip !== "die") {
    em.set(cx - 28 + f, y0 - 2, EMBER[2]);
    em.set(cx + 30 - f, y0 + 4, EMBER[1]);
    if (f % 2 === 0) em.set(cx + 1, y0 - 16, EMBER[3]);
  }
  return finish(b, em);
}

const PAINTERS: Record<EnemyKind, (clip: EnemyClip, f: number) => EnemyCel> = {
  imp: paintImp,
  raider: paintRaider,
  brute: paintBrute,
  stalker: paintStalker,
  warlock: paintWarlock,
  commander: paintCommander,
  overlord: paintOverlord,
};

export function paintEnemyAtlas(): EnemyAtlas {
  const kinds: EnemyKind[] = ["imp", "raider", "brute", "stalker", "warlock", "commander", "overlord"];
  const clips: EnemyClip[] = ["march", "attack", "die", "emerge", "roar"];
  const atlas = {} as EnemyAtlas;
  for (const kind of kinds) {
    atlas[kind] = {} as Record<EnemyClip, EnemyCel[]>;
    for (const clip of clips) {
      atlas[kind][clip] = Array.from(
        { length: clip === "emerge" ? 3 : clip === "die" ? 2 : 4 },
        (_, f) => PAINTERS[kind](clip, f),
      );
    }
  }
  return atlas;
}
