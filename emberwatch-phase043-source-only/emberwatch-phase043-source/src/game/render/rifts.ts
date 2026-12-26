import type { Assets } from "../assets/registry";
import { clamp, hash2 } from "../core/math";
import type { Ctx } from "../core/surface";
import type { RiftSystem } from "../enemies/RiftSystem";
import type { DynamicLighting } from "../lighting/DynamicLighting";

/**
 * Ground-level infernal fissures. Drawn straight onto the terrain so they read as
 * cracks in the world rather than floating portals, with animated lava, fire columns,
 * embers, smoke, ash and heat shimmer driven by the eleven-stage rift lifecycle.
 *
 * Each permanent rift owns a handcrafted sprite (indexed by layout variant) so no
 * two fissures look alike; the lava, embers and tremors animate on top of it.
 */
export function drawRifts(
  ctx: Ctx,
  assets: Assets,
  rifts: RiftSystem,
  light: DynamicLighting,
  origin: number,
  ground: number,
  t: number,
) {
  const sprites = assets.riftSprites;
  const lavaCel = Math.floor(t * 7) % 3;

  for (const rift of rifts.view()) {
    const sprite = sprites[rift.variant];
    const sx = Math.round(origin + rift.x);
    if (sx < -sprite.width || sx > ctx.canvas.width + sprite.width) continue;
    const left = sx - (sprite.width >> 1);
    const top = ground - 8;
    const tremor = rift.tremor > 0.25 ? (Math.floor(t * 26) % 2 ? 1 : -1) : 0;
    // Ground deformation: the whole fissure lifts and drops a pixel with the tremor.
    const lift = rift.tremor > 0.4 ? (Math.floor(t * 17) % 2 ? 1 : 0) : 0;
    const open = rift.open;
    const erupting = rift.stage === "fireEruption" || rift.stage === "demonEmergence";

    // Scorched earth: burnt ground spreading around an active rift, healing after dawn.
    if (rift.scorch > 0.08) {
      const half = Math.round(sprite.width * (0.62 + rift.scorch * 0.3));
      ctx.globalAlpha = clamp(rift.scorch * 0.85, 0, 0.85);
      ctx.fillStyle = "#241114";
      ctx.fillRect(sx - half, ground - 1, half * 2, 5);
      ctx.fillStyle = "#3a1a18";
      ctx.fillRect(sx - half + 6, ground - 2, half * 2 - 12, 3);
      ctx.globalAlpha = clamp(rift.scorch * 0.5, 0, 0.5);
      ctx.fillStyle = "#160a0f";
      for (let i = 0; i < 7; i++) {
        const px = sx + Math.round((hash2(i, rift.variant) - 0.5) * half * 1.9);
        const pw = 4 + Math.round(hash2(i, 9, rift.variant) * 8);
        ctx.fillRect(px, ground - 1, pw, 2);
      }
      // Scorched vegetation: burnt shrub skeletons at the scorch fringe.
      if (rift.scorch > 0.45) {
        ctx.globalAlpha = clamp(rift.scorch, 0, 1);
        ctx.fillStyle = "#1c1016";
        for (let i = 0; i < 3; i++) {
          const px = sx + Math.round((hash2(i, 77, rift.variant) - 0.5) * half * 1.7);
          const ph = 4 + Math.round(hash2(i, 79, rift.variant) * 4);
          ctx.fillRect(px, ground - ph, 2, ph);
          ctx.fillRect(px - 2, ground - ph + 1, 2, 1);
          ctx.fillRect(px + 2, ground - ph + 2, 2, 1);
        }
      }
      ctx.globalAlpha = 1;
    }

    // 1. Sealed cracks (always present) cross-fading into the opened fissure
    ctx.drawImage(light.lit(sprite.dormant, "terrain"), left + tremor, top - lift);
    if (open > 0.12) {
      ctx.globalAlpha = clamp((open - 0.12) / 0.55, 0, 1);
      ctx.drawImage(light.lit(sprite.open, "terrain"), left + tremor, top - lift);
      // 2. Molten lava rising inside the fissure as it opens: deep under-glow, then surface lava
      if (rift.intensity > 0.22) {
        ctx.globalAlpha = clamp((rift.intensity - 0.22) / 0.6, 0, 1) * clamp(open * 1.4, 0, 1) * 0.8;
        ctx.drawImage(sprite.deep, left + tremor, top - lift);
        ctx.globalAlpha = clamp((rift.intensity - 0.22) / 0.6, 0, 1) * clamp(open * 1.4, 0, 1);
        ctx.drawImage(light.lit(sprite.lava[lavaCel], "terrain"), left + tremor, top - lift);
        // Brighter core while fully active at night
        if (rift.intensity > 0.7) {
          ctx.globalAlpha = (rift.intensity - 0.7) * 2.2;
          ctx.drawImage(sprite.lava[(lavaCel + 1) % 3], left + tremor, top - lift);
        }
      }
      ctx.globalAlpha = 1;
    }

    // 3. Animated fire columns erupting from the fissure during violent stages
    if (erupting && rift.intensity > 0.55) {
      const columns = rift.size === "ancient" ? 4 : rift.size === "large" ? 3 : 2;
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < columns; i++) {
        const cxp = sx + Math.round((hash2(i, 91, rift.variant) - 0.5) * sprite.width * 0.72);
        const surge = 0.55 + 0.45 * Math.sin(t * 6.3 + i * 2.4 + rift.variant);
        const ch = Math.round((8 + hash2(i, 93, rift.variant) * (rift.size === "ancient" ? 22 : 14)) * surge * rift.intensity);
        if (ch < 4) continue;
        ctx.globalAlpha = 0.5 * rift.intensity * surge;
        ctx.fillStyle = "#ff8c26";
        ctx.fillRect(cxp, ground - ch, 2, ch);
        ctx.globalAlpha = 0.75 * rift.intensity * surge;
        ctx.fillStyle = "#ffd85a";
        ctx.fillRect(cxp, ground - Math.round(ch * 0.6), 1, Math.round(ch * 0.6));
        ctx.globalAlpha = 0.4 * rift.intensity * surge;
        ctx.fillStyle = "#fff2a6";
        ctx.fillRect(cxp, ground - Math.round(ch * 0.35), 1, 2);
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }

    // Atmospheric distortion over Ancient Abyssal Rifts: a dark trembling veil.
    if (rift.size === "ancient" && rift.intensity > 0.3) {
      const vh = Math.round(34 + rift.intensity * 22);
      ctx.globalAlpha = 0.1 * rift.intensity;
      ctx.fillStyle = "#140a18";
      for (let band = 0; band < 5; band++) {
        const sway = Math.round(Math.sin(t * 2.2 + band * 1.3) * (2 + band));
        ctx.fillRect(sx - Math.round(sprite.width * 0.42) + sway, ground - vh + band * (vh / 5), Math.round(sprite.width * 0.84), Math.ceil(vh / 5) - 1);
      }
      ctx.globalAlpha = 1;
    }

    // 4. Rising embers, flames, drifting ash, smoke and falling debris (pooled in RiftSystem)
    for (const kind of ["flame", "ember", "ash", "smoke", "debris"] as const) {
      const pool = rifts.particles[kind];
      for (const p of pool) {
        // world y: 0 = ground, negative = above the ground line (embers rise upward)
        const px = Math.round(origin + p.x);
        const py = Math.round(ground + p.y);
        if (px < -16 || px > ctx.canvas.width + 16 || py < -16) continue;
        const life = clamp(1 - p.age / p.life, 0, 1);
        if (kind === "smoke") {
          ctx.globalAlpha = life * 0.4;
          ctx.fillStyle = light.night > 0.4 ? "#2a1a20" : "#5a4a48";
          const s = p.size + Math.round(p.age * 2);
          ctx.fillRect(px - (s >> 1), py - (s >> 1), s, s - 1);
        } else if (kind === "ash") {
          ctx.globalAlpha = life * 0.5;
          ctx.fillStyle = light.night > 0.4 ? "#6b5560" : "#b9a89e";
          ctx.fillRect(px, py, 1, 1);
        } else if (kind === "debris") {
          ctx.globalAlpha = life;
          ctx.fillStyle = "#2b1b22";
          ctx.fillRect(px - 1, py - 1, 2, 2);
          ctx.fillStyle = "#4a3340";
          ctx.fillRect(px - 1, py - 1, 1, 1);
        } else {
          const heat = kind === "flame" ? 1 : 0;
          ctx.globalAlpha = life * (0.55 + heat * 0.4);
          ctx.fillStyle = heat
            ? (p.age * 9 % 3 > 2 ? "#fff2a6" : "#ff8c26")
            : (p.age * 11 % 3 > 2 ? "#ffd85a" : "#ff6c1c");
          ctx.fillRect(px, py, heat ? 2 : 1, heat ? 3 : 2);
          if (heat) {
            ctx.globalAlpha = life * 0.5;
            ctx.fillStyle = "#ff5a1e";
            ctx.fillRect(px - 1, py + 2, 4, 1);
          }
        }
      }
    }
    ctx.globalAlpha = 1;

    // 5. Small stones shivering around the rim while the ground trembles
    if (rift.tremor > 0.3) {
      ctx.fillStyle = "#3b2a34";
      for (let i = 0; i < 6; i++) {
        const jitter = Math.round(Math.sin(t * 22 + i * 2.1) * rift.tremor * 1.6);
        const px = sx + Math.round((hash2(i, 3) - 0.5) * sprite.width * 0.9) + jitter;
        const py = ground + 2 + Math.round(hash2(i, 8) * 4);
        ctx.fillRect(px, py, 2, 2);
      }
    }

    // 6. Faint smouldering glow under the sealed crack even while dormant
    if (rift.intensity >= 0.1 && rift.open < 0.3) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.1 + rift.intensity * 0.16;
      ctx.fillStyle = "#ff4a18";
      ctx.fillRect(sx - (sprite.width >> 2), ground - 3, sprite.width >> 1, 2);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }
  }
}

/** Foreground lower lip of each fissure, drawn after demons so they climb out from inside. */
export function drawRiftMouths(ctx: Ctx, assets: Assets, rifts: RiftSystem, light: DynamicLighting, origin: number, ground: number, t = 0) {
  for (const rift of rifts.view()) {
    if (rift.open <= 0.2) continue;
    const sprite = assets.riftSprites[rift.variant];
    const sx = Math.round(origin + rift.x);
    if (sx < -sprite.width || sx > ctx.canvas.width + sprite.width) continue;
    ctx.globalAlpha = clamp((rift.open - 0.2) / 0.5, 0, 1);
    const lift = rift.tremor > 0.4 ? (Math.floor(t * 17) % 2 ? 1 : 0) : 0;
    ctx.drawImage(light.lit(sprite.mouth, "terrain"), sx - (sprite.width >> 1), ground - 8 - lift);
    ctx.globalAlpha = 1;
  }
}

/** Warm red-orange illumination cast onto nearby grass, rocks, trees, walls and characters. */
export function drawRiftGlow(ctx: Ctx, assets: Assets, rifts: RiftSystem, origin: number, ground: number, t: number) {
  const glows = assets.riftGlows;
  const flicker = 0.86 + 0.14 * Math.sin(t * 9.3);
  ctx.save();
  // Keep the glow on the landscape: never wash out the sky above the horizon.
  ctx.beginPath();
  ctx.rect(0, ground - 74, ctx.canvas.width, ctx.canvas.height - (ground - 74));
  ctx.clip();
  ctx.globalCompositeOperation = "lighter";
  for (const rift of rifts.view()) {
    const intensity = rift.intensity * flicker;
    if (intensity < 0.06) continue;
    const sx = Math.round(origin + rift.x);
    if (sx < -140 || sx > ctx.canvas.width + 140) continue;
    const cy = ground - 4;
    const scale = rift.size === "ancient" ? 1.7 : rift.size === "large" ? 1.2 : 1;
    const wide = Math.round((glows.wide.width >> 1) * scale);
    const mid = Math.round((glows.mid.width >> 1) * scale);
    const core = Math.round((glows.core.width >> 1) * scale);
    ctx.globalAlpha = intensity * 0.55;
    ctx.drawImage(glows.wide, sx - wide, cy - wide, wide * 2, wide * 2);
    ctx.globalAlpha = intensity * 0.6;
    ctx.drawImage(glows.mid, sx - mid, cy - mid, mid * 2, mid * 2);
    ctx.globalAlpha = intensity;
    ctx.drawImage(glows.core, sx - core, cy - core, core * 2, core * 2);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

/** Thin wavering heat bands rising off the lava, kept subtle to protect the pixel grid. */
export function drawHeatShimmer(ctx: Ctx, rifts: RiftSystem, origin: number, ground: number, t: number) {
  for (const rift of rifts.view()) {
    if (rift.intensity < 0.5) continue;
    const cx = Math.round(origin + rift.x);
    if (cx < -60 || cx > ctx.canvas.width + 60) continue;
    const half = rift.size === "ancient" ? 46 : rift.size === "large" ? 34 : rift.size === "medium" ? 26 : 18;
    ctx.globalAlpha = 0.1 * rift.intensity;
    ctx.fillStyle = "#ff8c46";
    for (let band = 0; band < 3; band++) {
      const y = ground - 16 - band * 7;
      const sway = Math.round(Math.sin(t * 3.1 + band * 1.7) * (2 + band));
      ctx.fillRect(cx - half + sway, y, half * 2 - band * 6, 1);
    }
    ctx.globalAlpha = 1;
  }
}

/** Falling ash from darkened invasion clouds, drifting across the whole sky at night. */
export function drawAshfall(ctx: Ctx, rifts: RiftSystem, ground: number, t: number, night: number) {
  let strength = 0;
  for (const rift of rifts.view()) {
    if (rift.open > 0.5) strength = Math.max(strength, rift.intensity);
  }
  if (strength < 0.25) return;
  const flakes = 34;
  const w = ctx.canvas.width;
  ctx.fillStyle = night > 0.4 ? "#4a3a44" : "#8a7a72";
  for (let i = 0; i < flakes; i++) {
    const drift = t * (5 + hash2(i, 3) * 7) + Math.sin(t * 0.9 + i) * 22;
    const px = Math.round((hash2(i, 5) * w * 1.7 + drift) % w);
    const py = Math.round((hash2(i, 7) * ground + t * (11 + hash2(i, 9) * 9)) % ground);
    ctx.globalAlpha = strength * (0.14 + hash2(i, 11) * 0.16);
    ctx.fillRect(px, py, 1, 1);
    if (hash2(i, 13) > 0.8) ctx.fillRect(px + 1, py + 1, 1, 1);
  }
  ctx.globalAlpha = 1;
}

/** Dynamic red reflections of active rifts shimmering in the nearby water. */
export function drawRiftReflections(ctx: Ctx, rifts: RiftSystem, origin: number, waterTop: number, depth: number, t: number) {
  for (const rift of rifts.view()) {
    const intensity = rift.intensity;
    if (intensity < 0.3 || rift.open < 0.35) continue;
    const sx = Math.round(origin + rift.x);
    if (sx < -80 || sx > ctx.canvas.width + 80) continue;
    const half = Math.round((rift.size === "ancient" ? 52 : rift.size === "large" ? 38 : 26) * (0.5 + intensity * 0.5));
    const rows = Math.min(12, Math.max(4, depth - 2));
    for (let r = 0; r < rows; r++) {
      const y = waterTop + 1 + r;
      const sway = Math.round(Math.sin(t * 2.4 + r * 1.4 + rift.variant) * (1 + r * 0.5));
      const rw = Math.max(6, Math.round(half * (1 - r / rows) * (0.7 + 0.3 * Math.sin(t * 3.7 + r))));
      ctx.globalAlpha = intensity * 0.3 * (1 - r / rows);
      ctx.fillStyle = r % 3 === 0 ? "#ffa32a" : r % 3 === 1 ? "#ff6c1c" : "#b8350f";
      ctx.fillRect(sx - (rw >> 1) + sway, y, rw, 1);
    }
  }
  ctx.globalAlpha = 1;
}
