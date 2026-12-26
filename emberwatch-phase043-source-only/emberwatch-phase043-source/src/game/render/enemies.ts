import type { Assets } from "../assets/registry";
import { ENEMY_FRAMES, type EnemyCel } from "../assets/enemies";
import type { EnemyClip } from "../enemies/EnemyConfig";
import { print, textWidth } from "../core/letters";
import { clamp } from "../core/math";
import type { Ctx } from "../core/surface";
import type { DefenseSystem } from "../defense/DefenseSystem";
import { ENEMIES } from "../enemies/EnemyConfig";
import type { EnemyManager } from "../enemies/EnemyManager";
import type { DynamicLighting } from "../lighting/DynamicLighting";

export function drawEnemies(
  ctx: Ctx,
  assets: Assets,
  enemies: EnemyManager,
  defense: DefenseSystem,
  light: DynamicLighting,
  origin: number,
  ground: number,
  t: number,
) {
  for (const e of enemies.list) {
    const frame = ENEMY_FRAMES[e.kind];
    const sx = Math.round(origin + e.x);
    if (sx < -frame.w || sx > ctx.canvas.width + frame.w) continue;
    const spec = ENEMIES[e.kind];
    const cels = assets.enemies[e.kind];
    let clip: EnemyClip = e.dead
      ? "die"
      : e.state === "attack"
        ? "attack"
        : e.state === "emerge"
          ? "emerge"
          : e.state === "roar"
            ? "roar"
            : "march";
    if (e.state === "landing" || e.state === "stagger" || e.state === "retreat") clip = "march";
    const celList: EnemyCel[] = cels[clip];
    const idx = clip === "die"
      ? Math.min(celList.length - 1, Math.floor(e.deathAge * 5))
      : clip === "emerge"
        ? Math.min(celList.length - 1, Math.floor((e.emergeAge / spec.emergeSeconds) * celList.length))
        : clip === "roar"
          ? Math.min(celList.length - 1, Math.floor((e.roarAge / 1.2) * celList.length))
          : Math.floor(e.animTime * (clip === "attack" ? 7 : e.kind === "imp" ? 10 : 6)) % celList.length;
    const cel = celList[idx];
    const body = e.facing >= 0 ? cel.right : cel.left;
    const em = e.facing >= 0 ? cel.emissiveRight : cel.emissiveLeft;
    const dx = sx - frame.anchorX;

    // Demons climbing out of a fissure are revealed top-down and clipped at the rim,
    // so their lower half stays hidden inside the rift.
    if (e.state === "emerge") {
      const p = clamp(e.emergeAge / spec.emergeSeconds, 0, 1);
      const visH = Math.max(3, Math.round(frame.h * p));
      const lipY = ground - 3;
      const lit = light.lit(body, "knight");
      ctx.drawImage(lit, 0, 0, frame.w, visH, dx, lipY - visH, frame.w, visH);
      ctx.drawImage(em, 0, 0, frame.w, visH, dx, lipY - visH, frame.w, visH);
      if (p > 0.55) {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = (p - 0.55) * 1.2;
        ctx.drawImage(body, 0, 0, frame.w, visH, dx, lipY - visH, frame.w, visH);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
      }
      continue;
    }

    if (!e.dead) {
      ctx.fillStyle = "#0b0d1a";
      ctx.globalAlpha = 0.4;
      const sw = Math.round(spec.width * 0.55);
      ctx.fillRect(sx - (sw >> 1), ground, sw, 2);
      ctx.globalAlpha = 1;
    }

    // The Infernal Commander radiates a pulsing command aura while alive.
    if (!e.dead && e.kind === "commander") {
      const core = assets.riftGlows.core;
      const pulse = 0.16 + 0.1 * Math.sin(t * 5.2 + e.animTime);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = e.state === "roar" ? pulse * 3 : pulse;
      const gw = Math.round(core.width * (e.state === "roar" ? 2.4 : 1.5));
      ctx.drawImage(core, sx - (gw >> 1), ground - (gw >> 1) + 2, gw, gw);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
    }

    const alpha = e.dead ? clamp(1 - e.deathAge / 0.7, 0, 1) : 1;
    const shakeX = e.state === "roar" ? Math.round(Math.sin(t * 60) * 1.5) : 0;
    const dy = ground - frame.h + 1 + (e.dead ? Math.round(e.deathAge * 6) : 0);
    ctx.globalAlpha = alpha;
    ctx.drawImage(light.lit(body, "knight"), dx + shakeX, dy);
    if (!e.dead) ctx.drawImage(em, dx + shakeX, dy);
    if ((e.hitFlash > 0 || e.state === "roar") && !e.dead) {
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = e.state === "roar" ? 0.28 + 0.14 * Math.sin(t * 24) : 0.6;
      ctx.drawImage(body, dx + shakeX, dy);
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.globalAlpha = 1;

    if (!e.dead && e.hp < e.maxHp) {
      const bw = e.kind === "commander" ? 36 : e.kind === "brute" ? 30 : e.kind === "raider" ? 24 : e.kind === "stalker" ? 20 : 18;
      const bx = sx - (bw >> 1);
      const by = ground - spec.height - 6;
      ctx.fillStyle = "#16101d";
      ctx.fillRect(bx - 1, by - 1, bw + 2, 4);
      ctx.fillStyle = "#521a28";
      ctx.fillRect(bx, by, bw, 2);
      ctx.fillStyle = e.kind === "commander" ? "#ffd85a" : "#ff5f4a";
      ctx.fillRect(bx, by, Math.round((bw * e.hp) / e.maxHp), 2);
      // Elite crown tick above the commander's bar
      if (e.kind === "commander") {
        ctx.fillStyle = "#ffdf66";
        ctx.fillRect(sx - 1, by - 4, 3, 2);
      }
    }
  }

  // Arcing pixel arrows
  for (const a of defense.arrows) {
    const sx = Math.round(origin + a.x);
    const sy = Math.round(ground - a.y);
    if (sx < -20 || sx > ctx.canvas.width + 20) continue;
    const slope = clamp(Math.round(-a.vy / 85), -2, 2);
    ctx.fillStyle = "#161a2c";
    ctx.fillRect(sx - 4, sy - 1, 9, 3);
    ctx.fillStyle = "#b07a45";
    ctx.fillRect(sx - 3, sy, 6, 1);
    ctx.fillStyle = "#eef4f8";
    ctx.fillRect(sx + a.facing * 3, sy + slope, 2, 1);
    ctx.fillStyle = "#f2c84b";
    ctx.fillRect(sx - a.facing * 3, sy - slope, 2, 1);
  }

  // Impact sparks and embers
  for (const s of enemies.sparks) {
    const sx = Math.round(origin + s.x);
    const sy = Math.round(ground - s.y);
    ctx.globalAlpha = clamp(1 - s.age / s.life, 0, 1);
    ctx.fillStyle = s.colour;
    ctx.fillRect(sx, sy, 2, 2);
  }
  // Dark smoke from slain demons
  for (const s of enemies.smoke) {
    const sx = Math.round(origin + s.x);
    const sy = Math.round(ground - s.y);
    const life = clamp(1 - s.age / s.life, 0, 1);
    ctx.globalAlpha = life * 0.42;
    ctx.fillStyle = light.night > 0.4 ? "#241422" : "#4a3a44";
    const size = s.size + Math.round(s.age * 2);
    ctx.fillRect(sx - (size >> 1), sy - (size >> 1), size, size - 1);
  }
  ctx.globalAlpha = 1;

  // Floating pixel damage / bounty indicators
  for (const p of enemies.popups) {
    const sx = Math.round(origin + p.x) - (textWidth(p.text) >> 1);
    const sy = Math.round(ground - p.y);
    ctx.globalAlpha = clamp(1 - p.age / 0.85, 0, 1);
    print(ctx, p.text, sx - 1, sy, "#170f1d");
    print(ctx, p.text, sx + 1, sy, "#170f1d");
    print(ctx, p.text, sx, sy + 1, "#170f1d");
    print(ctx, p.text, sx, sy, p.colour);
  }
  ctx.globalAlpha = 1;
}
