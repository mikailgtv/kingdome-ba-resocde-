import { hash2, noise2 } from "../core/math";
import type { Ctx, Surface } from "../core/surface";

/** Loose clusters anchored to the woods. The smooth noise field is independent
 * of the wing beats and the two slow oscillators that set each lantern's pulse. */
export function drawFireflies(ctx: Ctx, w: number, ground: number, cam: number, t: number, strength: number, glow: Surface) {
  if (strength < 0.01) return;
  const radius = glow.width >> 1;
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = "#fbffa2";
  for (const layer of [0.73, 1.05]) {
    const half = (w / 2 + 30) / layer;
    const last = Math.ceil((cam + half) / 34);
    for (let i = Math.floor((cam - half) / 34); i <= last; i++) {
      const seed = 139 + i * 2 + (layer > 1 ? 1 : 0);
      const phase = hash2(i, seed) * Math.PI * 2;
      const tick = t * (0.27 + hash2(4, seed) * 0.3);
      const x = Math.round((i * 34 + hash2(seed, 4) * 30 - cam) * layer + w / 2 +
        (noise2(tick, 0, seed) - 0.5) * 33 + Math.sin(phase + tick * 2.6) * 5);
      const y = Math.min(ground - 3, Math.round(ground - 10 - (layer > 1 ? 46 : 94) * hash2(seed, 5) ** 1.4 +
        (noise2(tick, 2, seed) - 0.5) * 20 + Math.cos(phase + tick * 4) * 3));
      const pulse = 0.53 + 0.37 * Math.sin(tick * 2.7 + phase) + 0.1 * Math.sin(tick * 1.8 + seed);
      ctx.globalAlpha = pulse * strength * (layer > 1 ? 0.9 : 0.62);
      ctx.drawImage(glow, x - radius, y - radius);
      ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}