import { bayer } from "../core/math";
import { PixelBuffer, rgb } from "../core/pixel";
import { context, createSurface, type Ctx, type Surface } from "../core/surface";
import type { CastleAsset } from "../assets/castle";

/** Stepped, dithered radial light — no smooth vector gradients. */
export function makeGlow(radius: number, colour: string, strength: number, steps = 6): Surface {
  const b = new PixelBuffer(radius * 2 + 1, radius * 2 + 1);
  for (let y = -radius; y <= radius; y++)
    for (let x = -radius; x <= radius; x++) {
      const d = Math.sqrt(x * x + y * y) / radius;
      if (d >= 1) continue;
      const f = (1 - d) * (1 - d) * steps;
      const level = Math.floor(f) + (f % 1 > bayer(x + radius, y + radius) ? 1 : 0);
      if (level > 0) b.set(x + radius, y + radius, rgb(colour, Math.round((level / steps) * strength * 255)));
    }
  return b.toSurface();
}

export class Lighting {
  private sunHalo = makeGlow(95, "#fff0c2", 0.75, 12);
  private sunCore = makeGlow(22, "#fffbea", 1, 5);
  private window = makeGlow(11, "#ffab45", 0.42, 5);
  private gate = makeGlow(30, "#ff9836", 0.4, 7);
  private torch = makeGlow(16, "#ffa033", 0.6, 6);
  private moonHalo = makeGlow(64, "#9fc0f4", 0.5, 8);
  private ember = makeGlow(230, "#ff7a38", 0.62, 14);
  private lantern = makeGlow(30, "#ff9434", 0.5, 7);
  private hearth = makeGlow(72, "#ff8a30", 0.42, 9);
  readonly firefly = makeGlow(6, "#c8f060", 0.75, 4);
  private vignette: Surface | null = null;
  private vignetteAge = 0;
  private shafts = createSurface(820, 270);
  private lastShafts = "";

  /** Broad orange afterglow hugging the horizon under a low sun. */
  emberGlow(ctx: Ctx, x: number, y: number, strength: number) {
    if (strength < 0.02) return;
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = strength;
    ctx.drawImage(this.ember, x - 230, y - 230);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  moon(ctx: Ctx, sprite: Surface, x: number, y: number, strength: number) {
    ctx.globalAlpha = strength;
    ctx.drawImage(this.moonHalo, x - 64, y - 64);
    ctx.drawImage(sprite, x - (sprite.width >> 1), y - (sprite.height >> 1));
    ctx.globalAlpha = 1;
  }

  sun(ctx: Ctx, x: number, y: number, colour: string) {
    ctx.drawImage(this.sunHalo, x - 95, y - 95);
    ctx.drawImage(this.sunCore, x - 22, y - 22);
    ctx.fillStyle = colour;
    for (let j = -9; j <= 9; j++) {
      const half = Math.round(Math.sqrt(90 - j * j));
      ctx.fillRect(x - half, y + j, half * 2 + 1, 1);
    }
  }

  /** Slow-breathing shafts of sunlight across the whole scene. */
  rays(ctx: Ctx, sunX: number, sunY: number, bottom: number, t: number, colour: string, strength: number, lean: number) {
    if (strength < 0.03) return;
    // Rasterise the bands on an 8 fps light cel. The expensive blend runs once
    // per frame rather than once for each scanline of every shaft.
    const h = Math.min(this.shafts.height, bottom - sunY);
    const key = `${Math.floor(t * 8)}:${h}:${colour}:${Math.round(lean * 180)}`;
    if (key !== this.lastShafts) {
      this.lastShafts = key;
      const c = context(this.shafts);
      c.clearRect(0, 0, this.shafts.width, this.shafts.height);
      c.fillStyle = colour;
      const rays = [[0.35, 26], [0.68, 14], [1.0, 40], [1.45, 20]];
      rays.forEach(([slope, width], i) => {
        c.globalAlpha = (0.14 + 0.08 * Math.sin(t * 0.35 + i * 2.1)) * strength;
        for (let d = 12; d < h; d++) {
          const w = Math.round(width * (0.25 + d / 220));
          c.fillRect(32 + Math.round((d / slope) * Math.abs(lean) - w / 2), d, w, 1);
        }
      });
    }
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.translate(sunX, sunY);
    if (lean < 0) ctx.scale(-1, 1);
    ctx.drawImage(this.shafts, -32, 0);
    ctx.restore();
  }

  /** Flickering torch flames & warm night halos for walls, towers, and settlement buildings. */
  torchesOnly(ctx: Ctx, torches: { x: number; y: number }[], ox: number, oy: number, t: number, night: number) {
    torches.forEach((p, i) => {
      const x = Math.round(ox + p.x);
      const y = Math.round(oy + p.y);
      const f = Math.floor(t * 11 + i * 3 + ox * 0.1) % 3;
      ctx.fillStyle = "#e8601f";
      ctx.fillRect(x - 2, y - 2, 4, 4);
      ctx.fillStyle = "#ffb83d";
      ctx.fillRect(x - 1, y - 3 - (f === 1 ? 2 : f === 2 ? 1 : 0), 2, 4);
      ctx.fillStyle = "#fff3b0";
      ctx.fillRect(x - 1, y, 2, 2);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = (0.55 + 0.25 * Math.sin(t * 12 + i * 4)) * (0.45 + 0.55 * night);
      ctx.drawImage(this.torch, x - 16, y - 16);
      if (night > 0.15) {
        ctx.globalAlpha *= night * 0.65;
        ctx.drawImage(this.lantern, x - 30, y - 30);
      }
      ctx.restore();
    });
  }

  castleLights(ctx: Ctx, castle: CastleAsset, ox: number, oy: number, t: number, night: number) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    castle.windows.forEach((w, i) => {
      const x = Math.round(ox + w.x);
      const y = Math.round(oy + w.y);
      ctx.globalAlpha = 0.55 + 0.12 * Math.sin(t * 2.3 + i * 1.9) + 0.06 * Math.sin(t * 9 + i);
      const g = w.w > 10 ? this.gate : this.window;
      ctx.drawImage(g, x - (g.width >> 1), y - (g.height >> 1));
      if (night > 0.03) {
        const big = w.w > 10 ? this.hearth : this.lantern;
        ctx.globalAlpha *= night * 0.8;
        ctx.drawImage(big, x - (big.width >> 1), y - (big.height >> 1));
      }
    });
    ctx.restore();
    castle.torches.forEach((p, i) => {
      const x = Math.round(ox + p.x);
      const y = Math.round(oy + p.y);
      const f = Math.floor(t * 11 + i * 3) % 3;
      ctx.fillStyle = "#e8601f";
      ctx.fillRect(x - 2, y - 2, 4, 4);
      ctx.fillStyle = "#ffb83d";
      ctx.fillRect(x - 1, y - 3 - (f === 1 ? 2 : f === 2 ? 1 : 0), 2, 4);
      ctx.fillStyle = "#fff3b0";
      ctx.fillRect(x - 1, y, 2, 2);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.7 + 0.25 * Math.sin(t * 13 + i * 5) * Math.sin(t * 7);
      ctx.drawImage(this.torch, x - 16, y - 16);
      ctx.globalAlpha *= night;
      ctx.drawImage(this.hearth, x - 72, y - 72);
      ctx.restore();
    });
  }

  /** Dithered soft contact shadow on the ground. */
  shadow(ctx: Ctx, cx: number, y: number, width: number, strength = 1) {
    ctx.fillStyle = "#132430";
    for (let j = 0; j < 4; j++) {
      ctx.globalAlpha = (0.34 - j * 0.07) * strength;
      const w = Math.round(width * (1 - j * 0.07));
      ctx.fillRect(Math.round(cx - w / 2), y + j, w, 1);
    }
    ctx.globalAlpha = 1;
  }

  /** Tight shadow under a character's feet, plus a faint cast streak away from the light. */
  contactShadow(ctx: Ctx, x: number, y: number, side: number, low: number, strength: number) {
    ctx.fillStyle = "#0e1a28";
    ctx.globalAlpha = 0.42 * strength;
    ctx.fillRect(x - 8, y, 17, 1);
    ctx.globalAlpha = 0.28 * strength;
    ctx.fillRect(x - 10, y + 1, 21, 1);
    ctx.fillRect(x - 6, y + 2, 13, 1);
    const reach = Math.round(6 + low * 30);
    ctx.globalAlpha = 0.2 * strength;
    ctx.fillRect(side >= 0 ? x + 8 : x - 8 - reach, y, reach, 2);
    ctx.globalAlpha = 1;
  }

  grade(ctx: Ctx, w: number, h: number) {
    const changed = !this.vignette || this.vignette.width !== w || this.vignette.height !== h;
    this.vignetteAge = changed ? this.vignetteAge + 1 : 0;
    // while a zoom is animating, stretch the old one; repaint once the size has settled
    if (!this.vignette || this.vignetteAge > 20) {
      this.vignetteAge = 0;
      const b = new PixelBuffer(w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const dx = (x / w - 0.5) * 2;
          const dy = (y / h - 0.5) * 2;
          const f = Math.max(0, dx * dx * 0.7 + dy * dy * 0.55 - 0.45) * 8;
          const level = Math.floor(f) + (f % 1 > bayer(x, y) ? 1 : 0);
          if (level) b.set(x, y, rgb("#0d1a33", Math.min(110, level * 16)));
        }
      this.vignette = createSurface(w, h);
      context(this.vignette).drawImage(b.toSurface(), 0, 0);
    }
    ctx.drawImage(this.vignette, 0, 0, w, h);
  }
}
