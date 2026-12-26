import { hash2, makeRng } from "../core/math";
import { PixelBuffer, rgb } from "../core/pixel";
import { WOOD, STONE, GOLD, CRIMSON, ROCK } from "./palette";

/** Woven straw butt on a splayed oak easel, with concentric painted rings. */
export function paintTarget() {
  const p = new PixelBuffer(31, 39);
  const rng = makeRng(608);
  const twine = rgb("#ebaf5d");
  for (const sign of [-1, 1]) {
    p.line(13, 8, 13 + sign * 10, 34, WOOD[1], 4);
    p.line(13, 8, 13 + sign * 10, 34, WOOD[4], 2);
    p.line(14, 8, 14 + sign * 10, 34, WOOD[3]);
  }
  p.rect(6, 28, 19, 4, WOOD[2]);
  p.rect(6, 28, 19, 1, WOOD[4]);
  for (const x of [8, 22]) p.set(x, 29, STONE[4]);
  for (let i = 0; i < 70; i++) {
    const a = rng.range(0, Math.PI * 2);
    const dx = Math.cos(a), dy = Math.sin(a);
    const r = rng.int(11, 14);
    p.line(15 + dx * 10, 15 + dy * 10, 15 + dx * r, 15 + dy * r, rng.pick([WOOD[3], GOLD[1], twine]));
  }
  p.disc(16, 15, 11, WOOD[2]);
  p.disc(15, 14, 11, WOOD[4]);
  p.disc(15, 14, 10, twine);
  p.disc(15, 14, 9, WOOD[1]);
  p.disc(15, 14, 8, STONE[6]);
  p.disc(15, 14, 6, CRIMSON[2]);
  p.disc(15, 14, 4, STONE[6]);
  p.disc(15, 14, 2, CRIMSON[2]);
  p.set(14, 13, CRIMSON[3]);
  p.outline(WOOD[0]);
  return p.toSurface();
}

export function paintCrate(damaged: boolean) {
  const b = new PixelBuffer(24, 23);
  b.rect(1, 1, 22, 21, WOOD[1]);
  for (let x = 2; x < 22; x++) {
    for (let y = 2; y < 21; y++) {
      if ((x - 1) % 5 === 0) continue;
      b.set(x, y, WOOD[hash2(x, y >> 2, 90) < 0.3 ? 3 : 2]);
    }
  }
  for (const i of [0, 1, 2]) {
    b.line(3 + i, 4, 18 + i, 18, WOOD[4 - i], 2);
    b.line(18 + i, 4, 3 + i, 18, WOOD[4 - i], 2);
  }
  for (const y of [1, 19]) {
    b.rect(1, y, 22, 3, WOOD[3]);
    b.rect(1, y, 22, 1, STONE[4]);
    for (const x of [1, 19]) {
      b.rect(x, y, 4, 3, ROCK[1]);
      b.rect(x, y, 3, 1, ROCK[3]);
      b.set(x + 1, y + 1, STONE[5]);
    }
  }
  if (damaged) {
    for (const [x, y, dx, dy] of [[14, 1, 11, 6], [11, 6, 14, 10], [14, 10, 8, 15], [9, 14, 11, 21], [11, 12, 18, 16]]) {
      b.line(x - 1, y, dx - 1, dy, WOOD[4]);
      b.line(x, y, dx, dy, WOOD[0], 2);
    }
  }
  b.outline(WOOD[0]);
  return b.toSurface();
}