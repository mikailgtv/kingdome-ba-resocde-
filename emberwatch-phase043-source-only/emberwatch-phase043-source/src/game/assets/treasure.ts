import { hash2 } from "../core/math";
import { PixelBuffer, rgb } from "../core/pixel";
import { GOLD, WOOD } from "./palette";

const dark = rgb("#4a2419");
const edge = rgb("#bc601b");
const amber = rgb("#f4961f");
const face = rgb("#ffd33c");
const shine = rgb("#fff6a8");

/** The rim, embossed diamond and specular streak move separately as the coin turns. */
export function paintCoin(frame: number) {
  const b = new PixelBuffer(13, 13);
  const r = [5, 5, 4, 2, 1, 2, 4, 5][frame];
  const turn = frame < 4 ? -1 : 1;
  for (let y = -5; y <= 5; y++) {
    const half = Math.round(r * Math.sqrt(1 - (y / 5.5) ** 2));
    for (let x = -half; x <= half; x++) {
      const rim = Math.abs(x) === half || Math.abs(y) === 5;
      let c = x + y < 0 ? face : amber;
      if (rim) c = y + x < 0 ? shine : edge;
      else if (Math.abs(x) === half - 1 || Math.abs(y) === 4) c = y + x < 0 ? edge : face;
      else if (Math.abs(x - turn) + Math.abs(y) === 2 && r >= 4) c = shine;
      if (r === 1) c = x < 0 ? shine : x === 0 ? face : edge;
      b.set(x + 6, y + 6, c);
    }
  }
  b.outline(dark);
  return b.toSurface();
}

export function paintChest(open: boolean) {
  const b = new PixelBuffer(27, 23);
  const lid = open ? 1 : 5;
  b.rect(2, 12, 23, 10, WOOD[2]);
  for (let x = 2; x < 25; x++) {
    for (let y = 12; y < 21; y++) {
      const v = (y === 16 || y === 20 ? 1 : 2) + (hash2(x >> 2, y) > 0.6 ? 1 : 0);
      b.set(x, y, WOOD[v]);
    }
  }
  b.rect(1, lid + 2, 25, 6, WOOD[2]);
  b.rect(3, lid, 21, 3, WOOD[4]);
  b.rect(2, lid + 1, 23, 1, GOLD[1]);
  b.rect(1, lid + 5, 25, 1, WOOD[1]);
  for (const x of [3, 21]) {
    b.rect(x - 1, lid + 2, 5, 20 - lid, WOOD[1]);
    b.rect(x, lid, 3, 21 - lid, GOLD[0]);
    b.rect(x, lid + 1, 2, 19 - lid, GOLD[1]);
    b.rect(x, lid, 2, 3, GOLD[2]);
    for (const y of [lid + 3, 16, 19]) b.set(x + 1, y, GOLD[3]);
  }
  if (open) {
    b.rect(4, 4, 19, 7, WOOD[0]);
    b.rect(4, 10, 19, 2, WOOD[1]);
    b.set(6, 10, GOLD[1]);
    b.set(7, 10, GOLD[2]);
  }
  b.rect(1, 11, 25, 3, dark);
  b.rect(2, 11, 23, 1, GOLD[2]);
  b.rect(2, 12, 23, 1, GOLD[0]);
  b.rect(10, 10, 7, 7, WOOD[0]);
  b.rect(11, 10, 5, 6, open ? GOLD[0] : GOLD[2]);
  b.rect(11, 10, 5, 1, GOLD[3]);
  b.rect(13, 12, 1, 3, dark);
  b.outline(WOOD[0]);
  return b.toSurface();
}