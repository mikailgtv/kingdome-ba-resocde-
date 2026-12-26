import { hash2 } from "../core/math";
import { PixelBuffer, rgb } from "../core/pixel";
import { GOLD } from "./palette";

const crest = [rgb("#3363cc", 146), rgb("#299fea", 190), rgb("#61e6ff"), rgb("#cefbff"), rgb("#fffdea"), GOLD[2]];

/** A ten-cel, wind-torn crescent. Flecks of gold echo the knight's royal colours. */
export function paintWave(frame: number) {
  const b = new PixelBuffer(46, 47);
  const h = [11, 16, 21, 22, 22, 22, 22, 21, 19, 15][frame];
  for (let j = -h; j <= h; j++) {
    const v = Math.abs(j / h);
    const tip = Math.round(38 - v * v * 16);
    const width = Math.ceil((1 - v ** 1.6) * (9 + hash2(j >> 1, frame) * 15));
    for (let i = 0; i < width + 2; i++) {
      const idx = i === 0 ? 5 : i <= 2 ? 4 : i < 5 ? 3 : i < 8 ? 2 : i < 12 ? 1 : 0;
      if (i > 7 && hash2(i >> 1, j, frame) < 0.17) continue;
      b.set(tip - i, j + 23, crest[idx]);
    }
    if (hash2(j, frame) > 0.69) b.rect(tip - width - 7, j + 23, 5, 1, crest[2]);
    if ((j + frame) % 5 === 0) b.set(tip + 2, j + 23, crest[4]);
  }
  return b.toSurface();
}