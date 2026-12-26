import type { Ctx, Surface } from "../core/surface";
import { wind } from "./wind";

/** Cloth simulated column by column — stays crisp on the pixel grid. `colours`: four cloth tones, then trim. */
export function drawFlag(ctx: Ctx, x: number, y: number, length: number, size: number, t: number, phase: number, colours: string[]) {
  for (let i = 0; i < length; i++) {
    const k = i / length;
    const wave = Math.sin(i * 0.42 - t * 6.5 + phase);
    const dy = Math.round(wave * k * 3 + k * k * (2 - wind(phase * 100, t) * 2));
    const h = Math.max(2, Math.round(size * (1 - k * 0.45)));
    const slope = Math.cos(i * 0.42 - t * 6.5 + phase);
    // swallow tail
    const notch = k > 0.74 ? Math.round((k - 0.74) * 3 * h) : 0;
    ctx.fillStyle = colours[slope > 0.35 ? 3 : slope < -0.35 ? 1 : 2];
    if (notch > 0) {
      const half = Math.max(1, Math.round((h - notch) / 2));
      ctx.fillRect(x + i, y + dy, 1, half);
      ctx.fillRect(x + i, y + dy + h - half, 1, half);
    } else ctx.fillRect(x + i, y + dy, 1, h);
    if (notch === 0 && i > 1) {
      ctx.fillStyle = colours[4];
      ctx.fillRect(x + i, y + dy + Math.floor(h / 2), 1, 1);
    }
    ctx.fillStyle = colours[0];
    ctx.fillRect(x + i, y + dy + h, 1, 1);
  }
}

/** Sways a tree by shifting horizontal slices; the base stays rooted. */
export function drawSwaying(ctx: Ctx, s: Surface, x: number, y: number, t: number, phase: number, amp: number) {
  const slice = 5;
  const bend = Math.sin(t * 1.1 + phase) * 0.6 + wind(phase * 90, t) * 0.6;
  for (let sy = 0; sy < s.height; sy += slice) {
    const h = Math.min(slice, s.height - sy);
    const k = Math.max(0, 1 - sy / (s.height * 0.75));
    const flutter = Math.sin(t * 2.4 + sy * 0.23 + phase) * 0.35;
    const dx = Math.round((bend + flutter) * amp * k);
    ctx.drawImage(s, 0, sy, s.width, h, x + dx, y + sy, s.width, h);
  }
}
