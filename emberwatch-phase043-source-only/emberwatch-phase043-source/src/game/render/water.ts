import { hash2, mod } from "../core/math";
import { context, createSurface, type Ctx, type Surface } from "../core/surface";
import type { DynamicLighting } from "../lighting/DynamicLighting";

/** Where the sun or moon stands, for the glitter path beneath it. */
export interface SkyLight {
  x: number;
  strength: number;
  colour: string;
}

export class Water {
  private mirror: Surface = createSurface(1, 1);

  /** Rippled mirror of everything already drawn above `top`. */
  draw(ctx: Ctx, canvas: Surface, w: number, h: number, top: number, cam: number, t: number, light: DynamicLighting, sky: SkyLight) {
    const depth = h - top;
    if (depth <= 0) return;
    const reach = Math.min(top, Math.ceil(depth * 1.55) + 2);
    if (this.mirror.width !== w || this.mirror.height !== reach) {
      this.mirror.width = w;
      this.mirror.height = reach;
    }
    // copy once, then read rows from the copy: drawing a canvas onto itself is slow
    const m = context(this.mirror);
    m.drawImage(canvas, 0, top - reach, w, reach, 0, 0, w, reach);

    const tint = light.waterColour;
    ctx.fillStyle = tint;
    ctx.fillRect(0, top, w, depth);
    for (let i = 0; i < depth; i++) {
      // compress vertically so more of the castle appears in the mirror
      const sy = Math.max(0, reach - 1 - Math.floor(i * 1.55));
      const amp = 0.4 + i * 0.035;
      const dx = Math.round(Math.sin(t * 2.1 + i * 0.75) * amp + Math.sin(t * 1.2 - i * 0.29) * amp * 0.6);
      ctx.drawImage(this.mirror, 0, sy, w, 1, dx, top + i, w, 1);
    }
    // cool tint deepening in stepped bands
    ctx.fillStyle = tint;
    const band = 9;
    for (let i = 0; i < depth; i += band) {
      ctx.globalAlpha = Math.min(0.74, 0.3 + (i / band) * 0.075);
      ctx.fillRect(0, top + i, w, band);
    }
    const glint = light.glintColour;
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = glint;
    ctx.fillRect(0, top, w, 1);

    // drifting glints
    const count = Math.round((w * depth) / 380);
    for (let i = 0; i < count; i++) {
      const row = Math.floor(hash2(i, 31) ** 1.2 * (depth - 2)) + 2;
      const speed = 2 + hash2(i, 32) * 5;
      const depthFactor = 1 + (row / depth) * 0.25;
      const x = Math.round(mod(hash2(i, 33) * (w + 60) + t * speed - cam * depthFactor, w + 60) - 30);
      const pulse = Math.sin(t * (0.8 + hash2(i, 34) * 1.6) + i);
      if (pulse < 0) continue;
      ctx.globalAlpha = pulse * 0.55;
      ctx.fillStyle = i % 7 === 0 ? sky.colour : glint;
      ctx.fillRect(x, top + row, 2 + Math.floor(hash2(i, 35) * (3 + row * 0.1)), 1);
    }

    // broken column of light under the sun or moon
    if (sky.strength > 0.03) {
      ctx.fillStyle = sky.colour;
      const sparks = Math.min(150, Math.round(depth * 1.1));
      for (let i = 0; i < sparks; i++) {
        const row = 3 + Math.floor(hash2(i, 61) * (depth - 3));
        const spread = 5 + row * 0.24;
        const off = (hash2(i, 62) + hash2(i, 63) - 1) * spread;
        const pulse = Math.sin(t * (1.1 + hash2(i, 64) * 2) + i * 3.7);
        if (pulse < -0.25) continue;
        ctx.globalAlpha = (0.35 + pulse * 0.5) * sky.strength;
        const len = 2 + Math.floor(hash2(i, 65) * (3 + row * 0.09));
        ctx.fillRect(Math.round(sky.x + off + Math.sin(t * 0.9 + row) * 1.5 - len / 2), top + row, len, 1);
      }
    }
    ctx.globalAlpha = 1;
  }
}
