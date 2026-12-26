import { clamp, hash2 } from "../core/math";
import { rgb } from "../core/pixel";
import { castleWorkshop, paintCastle } from "./castle";
import { GLOW, GOLD, LEAF_RAMPS, ROCK, ROOF, STONE, WOOD } from "./palette";

const OAK = [...WOOD, rgb("#cf9554"), rgb("#f5c879")];
const CEDAR = ["#301924", "#54232a", "#813635", "#b35332", "#df793c", "#ffc264"].map(c => rgb(c));
const INK = WOOD[0];

// The first two settlements use the same timber framing, progressively clad in stone.
function timberKit(site: ReturnType<typeof castleWorkshop>) {
  const { b, G, windows, torches, rng, finial } = site;

  function post(x: number, top: number, end: number, width = 6, cut = false) {
    const start = top + (cut ? 6 : 0);
    b.rect(x - 1, start, width + 2, end - start, INK);
    for (let i = 0; i < width; i++) {
      const tip = cut ? Math.abs((width >> 1) - i) * 2 : 0;
      const tone = (i < 2 ? 4 : i >= width - 2 ? 2 : 3) + (hash2(x, 0) > 0.68 ? 1 : 0);
      for (let y = top + tip; y < end; y++) {
        const grain = hash2(x + i, y >> 2);
        const shade = grain < 0.12 ? -1 : grain > 0.85 ? 1 : 0;
        b.set(x + i, y, OAK[y < top + tip + 2 ? 5 : clamp(tone + shade - (y > G - 7 ? 1 : 0), 1, 5)]);
      }
    }
  }

  function beam(x: number, y: number, width: number, h = 4) {
    b.rect(x - 1, y - 1, width + 2, h + 3, INK);
    b.rect(x, y, width, h, OAK[3]);
    b.rect(x, y, width, 1, OAK[5]);
    b.rect(x, y + h - 1, width, 1, OAK[2]);
    for (let i = 2; i < width - 3; i += rng.int(4, 10)) b.rect(x + i, y + 1, 3, 1, rng.pick([OAK[2], OAK[4]]));
    for (const sx of [x + 1, x + width - 4]) {
      b.rect(sx, y, 3, h, ROCK[1]);
      b.rect(sx, y, 3, 1, ROCK[3]);
      b.set(sx + 1, y + 2, STONE[5]);
    }
  }

  function brace(x: number, y: number, dx: number, dy: number) {
    b.line(x - 2, y - 2, x + dx - 2, y + dy - 2, INK, 5);
    b.line(x - 1, y - 1, x + dx - 1, y + dy - 1, OAK[3], 3);
    b.line(x - 1, y - 1, x + dx - 1, y + dy - 1, OAK[5]);
  }

  function stockade(x0: number, count: number, height: number, floor = G) {
    for (let j = 0; j < count; j++) {
      const x = x0 + j * 6;
      const y = floor - height + rng.int(-2, 2);
      post(x, y + 6, floor, 5);
      for (let i = 0; i < 7; i++) {
        const half = i >> 1;
        b.rect(x + 2 - half, y + i, half * 2 + 1, 1, INK);
        b.rect(x + 2 - half, y + i, half + 1, 1, i < 5 ? OAK[5] : OAK[4]);
        if (half) b.rect(x + 3, y + i, half, 1, OAK[2]);
      }
    }
    const span = count * 6;
    beam(x0 - 1, floor - height + 11, span + 1, 3);
    if (height > 24) beam(x0 - 1, floor - 10, span + 1, 3);
    for (let x = x0; x < x0 + span; x += 18) {
      b.rect(x, floor - height + 9, 3, 7, OAK[1]);
      b.line(x, floor - height + 9, x + 2, floor - height + 14, OAK[5]);
      b.set(x + 1, floor - height + 11, STONE[5]);
    }
  }

  /** A flared hipped roof. The two pitches catch different bands of light. */
  function roof(x: number, y: number, half: number, h: number, slate = false) {
    const tiles = slate ? ROOF : CEDAR;
    for (let j = 0; j < h; j++) {
      const k = (j + 1) / h;
      const r = Math.round(half * (0.09 + 0.91 * k ** 1.35));
      const row = Math.floor(j / 4);
      for (let i = -r; i <= r; i++) {
        const col = i + r + (row % 2) * 3;
        const grain = hash2(Math.floor(col / 6), row, 12);
        let v = i < -r * 0.36 ? 4 : i < r * 0.52 ? 3 : 2;
        if (grain < 0.18) v--;
        if (grain > 0.8) v++;
        if (j % 4 === 3 || col % 6 === 0) v--;
        if (j % 4 === 0 && i < 0) v++;
        b.set(x + i, y + j, tiles[clamp(v, 0, 5)]);
      }
      b.rect(x - r - 2, y + j, 2, 1, INK);
      b.rect(x - r, y + j, 2, 1, tiles[5]);
      b.rect(x + r, y + j, 2, 1, INK);
      b.set(x - Math.round(r * 0.36), y + j, tiles[4]);
    }
    beam(x - half, y + h, half * 2 + 1);
    for (let i = -half + 4; i < half; i += 7) {
      b.rect(x + i, y + h + 4, 3, 3, INK);
      b.set(x + i, y + h + 4, OAK[4]);
    }
    b.rect(x - 5, y - 2, 11, 3, tiles[1]);
    b.rect(x - 5, y - 2, 9, 1, tiles[5]);
    finial(x, y);
  }

  function lookout(x: number, y: number, half: number) {
    const left = x - half;
    const w = half * 2 + 1;
    b.rect(left, y, w, 36, INK);
    for (let i = -1; i <= 1; i++) {
      const sx = x + i * (half - 13);
      b.rect(sx - 6, y + 6, 13, 13, OAK[1]);
      b.rect(sx - 5, y + 8, 11, 10, GLOW[0]);
      b.rect(sx - 5, y + 10, 11, 8, GLOW[1]);
      b.rect(sx - 4, y + 12, 9, 6, GLOW[2]);
      b.rect(sx - 1, y + 8, 2, 12, OAK[1]);
      b.rect(sx - 6, y + 11, 13, 1, OAK[1]);
      windows.push({ x: sx, y: y + 14, w: 9, h: 10 });
    }
    for (const sign of [-1, 1]) {
      const edge = x + sign * (half - 3);
      brace(edge, y + 14, -sign * 10, -11);
      post(edge - 2, y, y + 34, 5);
      post(x + sign * 10 - 2, y, y + 30, 4);
    }
    b.rect(left - 2, y + 22, w + 4, 11, OAK[2]);
    for (let i = -half; i <= half; i += 4) {
      b.rect(x + i, y + 22, 3, 11, rng.pick([OAK[3], OAK[2], OAK[4]]));
      b.set(x + i + 1, y + 25, OAK[5]);
    }
    for (let i = 0; i <= 6; i++) post(left - 4 + Math.round((w + 4) * i / 6), y + 16, y + 34, 4);
    beam(left - 5, y + 18, w + 10, 3);
    beam(left - 5, y + 32, w + 10, 5);
  }

  function simpleGate(x: number) {
    b.rect(x - 16, G - 44, 33, 44, INK);
    for (let i = -14; i <= 14; i++) {
      const top = G - 42 + Math.max(0, Math.abs(i) - 8);
      for (let y = top; y < G; y++) {
        const d = Math.hypot(i, (G - y) * 0.72) + hash2(i, y) * 2;
        b.set(x + i, y, d < 12 ? GLOW[0] : d < 17 ? OAK[2] : d < 22 ? OAK[1] : INK);
      }
    }
    for (const sign of [-1, 1]) {
      const sx = x + sign * 19;
      post(sx - 4, G - 52, G, 8);
      for (const y of [G - 44, G - 11]) {
        b.rect(sx - 5, y, 10, 4, ROCK[0]);
        b.rect(sx - 5, y, 10, 1, ROCK[2]);
        b.set(sx - 3, y + 1, ROCK[4]);
        b.set(sx + 2, y + 1, ROCK[3]);
      }
      b.rect(sx - 1, G - 30, 2, 9, INK);
      b.rect(sx - 2, G - 31, 5, 3, ROCK[1]);
      torches.push({ x: sx, y: G - 33 });
    }
    beam(x - 26, G - 49, 53, 5);
    windows.push({ x, y: G - 16, w: 16, h: 24 });
  }

  return { post, beam, brace, stockade, roof, lookout, simpleGate };
}

export function paintWatchtower() {
  const site = castleWorkshop(182, 143, 81);
  const { b, G, flag, banner, ivy, chimneys } = site;
  const { post, beam, brace, stockade, lookout, roof, simpleGate } = timberKit(site);
  const x = 87;

  // A cook shed just visible over the palisade, with a rough fieldstone flue.
  b.rect(21, G - 42, 48, 35, OAK[1]);
  b.rect(34, G - 68, 10, 24, INK);
  for (let j = 0; j < 18; j += 3) {
    b.rect(35, G - 67 + j, 8, 2, STONE[j % 2 ? 3 : 2]);
    b.rect(35, G - 67 + j, j % 2 ? 3 : 5, 2, STONE[4]);
  }
  b.rect(32, G - 69, 14, 3, ROCK[1]);
  b.rect(33, G - 69, 11, 1, ROCK[4]);
  chimneys.push({ x: 38, y: G - 70 });
  for (let j = 0; j < 17; j++) {
    const start = 36 - j;
    b.rect(start - 1, G - 57 + j, 49, 1, INK);
    for (let i = 0; i < 46; i++) {
      const col = (i + start + 3 * (j >> 2)) % 6;
      const shade = j % 4 === 3 || col === 0 ? 0 : col < 3 ? 2 : 1;
      b.set(start + i, G - 57 + j, ROOF[shade + 1 + (hash2(i >> 2, j >> 2) > 0.75 ? 1 : 0)]);
    }
  }
  beam(16, G - 40, 53);
  stockade(6, 11, 34);
  stockade(111, 11, 35);
  for (const edge of [9, 52, 126, 166]) {
    post(edge, G - 41, G, 7, true);
    beam(edge - 1, G - 30, 9, 3);
  }
  for (const sign of [-1, 1]) {
    const sx = x + sign * 27;
    post(sx - 4, 72, G, 8);
    brace(sx, G - 60, 10 * sign, -11);
    brace(sx, G - 24, sign * 10, 22);
    beam(sx - 5, G - 40, 10);
  }
  brace(x - 21, G - 70, 43, 24);
  brace(x + 21, G - 70, -43, 24);
  simpleGate(x);
  lookout(x, 47, 32);
  roof(x, 20, 39, 28);
  flag(x, 20, 17, 27);
  banner(x - 5, 69, 22);
  // Twining hops and tiny, sunlit leaves break up the rigid rails.
  for (const [sx, h] of [[14, 20], [55, 34], [114, 26], [160, 17]]) ivy(sx, G - 1, 13, h);
  for (const sx of [55, 109]) {
    for (let i = 0; i < 8; i++) {
      const sy = 82 + Math.floor(hash2(i, sx) * 4);
      b.set(sx + i, sy, LEAF_RAMPS.oak[3 + i % 3]);
      b.set(sx + i, sy + 1, LEAF_RAMPS.oak[1]);
    }
  }
  return site.finish();
}

export function paintOutpost() {
  const site = castleWorkshop(208, 162, 12);
  const { b, G, masonry, merlons, gate, slit, ivy, flag, banner } = site;
  const { stockade, lookout, roof, brace, beam } = timberKit(site);
  const x = 100;
  masonry(12, G - 38, 184, 38, false, -1);
  stockade(13, 30, 23, G - 34);
  for (const edge of [6, 175]) {
    masonry(edge, G - 63, 25, 63, true);
    merlons(edge, G - 64, 25);
    slit(edge + 12, G - 49);
    banner(edge + 7, G - 33, 23);
  }
  for (const sign of [-1, 1]) {
    const sx = x + sign * 49;
    slit(sx, G - 28);
    brace(x + sign * 25, G - 63, sign * 14, -19);
  }
  masonry(x - 32, G - 89, 65, 89, true);
  b.rect(x - 32, G - 75, 65, 3, STONE[2]);
  masonry(x - 38, G - 17, 77, 17, false, -1);
  for (const sx of [x - 33, x + 27]) masonry(sx, G - 74, 7, 74, false);
  beam(x - 35, G - 72, 71);
  gate(x);
  lookout(x, 52, 34);
  roof(x, 22, 43, 31, true);
  flag(x, 22, 18, 28);
  banner(x - 5, 75, 24);
  ivy(15, G - 1, 20, 26);
  ivy(72, G - 1, 19, 21);
  ivy(189, G - 1, 20, 38);
  return site.finish();
}

export function paintKeep() {
  const site = castleWorkshop(246, 185, 43);
  const { b, G, masonry, merlons, gate, slit, ivy, flag, banner, windowAt, cone, darken } = site;
  const { roof } = timberKit(site);
  masonry(79, 56, 80, G - 56, false);
  masonry(76, 58, 8, G - 58, true);
  masonry(154, 58, 8, G - 58, true);
  merlons(79, 56, 80);
  roof(119, 20, 46, 31, true);
  flag(119, 20, 17, 28);
  for (const x of [89, 103, 131, 145]) windowAt(x, 73, 5, 12);
  banner(114, 68, 24);
  masonry(31, G - 57, 182, 57, false, -1);
  merlons(31, G - 57, 182);
  for (const x of [56, 76, 166, 186]) slit(x, G - 42);
  b.rect(32, G - 24, 180, 1, STONE[5]);
  for (const [x, y] of [[14, 92], [196, 86]]) {
    darken(x + 36, 136, 7, 49, 0.42);
    masonry(x, y, 36, G - y, true);
    masonry(x - 2, G - 18, 40, 18, true, -1);
    merlons(x, y, 36);
    cone(x + 18, y - 8, 18, 36);
    flag(x + 18, y - 44, 14, 19);
    windowAt(x + 15, y + 15, 6, 11);
    slit(x + 6, y + 37);
    slit(x + 28, y + 37);
    banner(x + 13, y + 36, 28);
  }
  masonry(85, 106, 69, G - 106, false, 1);
  merlons(85, 106, 69);
  for (const x of [84, 143]) {
    masonry(x, 113, 11, G - 113, true);
    slit(x + 4, 121);
  }
  b.rect(111, 118, 17, 3, STONE[2]);
  b.rect(113, 117, 13, 2, GOLD[2]);
  for (const x of [113, 118, 123]) b.rect(x, 114, 3, 3, GOLD[1]);
  gate(119);
  ivy(23, G - 1, 16, 35);
  ivy(76, G - 1, 15, 25);
  ivy(184, G - 1, 25, 39);
  ivy(226, G - 1, 15, 21);
  return site.finish();
}

export const CASTLE_PAINTERS = [paintWatchtower, paintOutpost, paintKeep, paintCastle];