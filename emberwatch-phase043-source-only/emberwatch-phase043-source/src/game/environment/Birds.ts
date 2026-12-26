import { hash2, mod } from "../core/math";
import { WORLD } from "../config";
import { PixelBuffer, rgb } from "../core/pixel";
import type { Ctx, Surface } from "../core/surface";

const WINGS = [
  ["##......#", ".##....##", "..##..##.", "...####.."],
  ["", "##.....##", ".###..##.", "...####.."],
  ["", "", "###...###", "..#####.."],
  ["", "", "", "#########"],
  ["", "", "", "..#####..", "###....##"],
  ["", "", "", "...###...", "..##.##..", ".##...##."],
];
const BEAT = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1];

export function paintBirds() {
  return WINGS.map(wing => {
    const b = new PixelBuffer(10, 7);
    const ink = rgb("#233753");
    wing.forEach((row, y) => {
      for (let i = 0; i < row.length; i++) if (row[i] === "#") b.set(i, y, y === 3 ? ink : rgb("#314d69"));
    });
    b.rect(4, 3, 3, 1, ink);
    b.rect(3, 4, 3, 1, rgb("#607893"));
    b.set(6, 2, ink);
    return b.toSurface();
  });
}

/** Flights have off-screen lead-in and tail time. Group members share a path,
 * but glide and beat their wings on different schedules. */
export function drawBirds(ctx: Ctx, frames: Surface[], w: number, ground: number, cam: number, t: number, strength: number, scatter = 1) {
  if (strength < 0.01) return;
  for (let lane = 0; lane < 2; lane++) {
    const period = lane ? 49 : 33;
    const local = t * (scatter > 1.05 ? 1.35 : 1) + (lane ? 34 : 14);
    const trip = Math.floor(local / period);
    const seed = trip * 3 + lane;
    const duration = seed === 0 ? 26 : 18 + 12 * hash2(seed, 523);
    const u = mod(local, period) / duration;
    if (u > 1) continue;
    const sign = (lane + trip) % 2 ? -1 : 1;
    const count = seed === 0 ? 6 : 3 + Math.floor(5 * hash2(seed, 528));
    const span = 115 + count * 6;
    const lead = -span + u * (w + 2 * span) - (cam - WORLD.castleX) * 0.03 * sign;
    const deck = 218 + Math.max(0, ground - 300) * 0.43;
    const altitude = Math.min(ground * 0.8, deck - lane * 31) + Math.sin(u * 6 + seed) * 13;
    ctx.save();
    if (sign < 0) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.globalAlpha = strength * (lane ? 0.6 : 0.95);
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? -1 : 1;
      const rank = Math.ceil(i / 2);
      const x = Math.round(lead - rank * 17 - hash2(seed, i + 1) * 10 + Math.sin(t + i) * 2);
      const y = Math.round(ground - altitude + side * rank * (6 + hash2(i, seed) * 4) + Math.sin(t * 1.3 + i) * 4);
      const flutter = mod(t * (12 + 4 * hash2(i, seed)) + i * 7, 34);
      const cel = flutter >= 30 ? 3 : BEAT[Math.floor(flutter) % 10];
      ctx.drawImage(frames[cel], x, y);
    }
    ctx.restore();
  }
}