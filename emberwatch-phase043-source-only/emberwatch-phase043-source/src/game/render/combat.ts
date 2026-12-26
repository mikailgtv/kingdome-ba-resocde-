import type { Assets } from "../assets/registry";
import type { CombatController, PracticeObject } from "../combat/CombatController";
import { clamp, hash2 } from "../core/math";
import type { Ctx } from "../core/surface";
import type { DynamicLighting } from "../lighting/DynamicLighting";

export function drawPractice(ctx: Ctx, assets: Assets, light: DynamicLighting, combat: CombatController,
  origin: number, ground: number) {
  for (const o of combat.objects) {
    const x = origin + o.x;
    if (x < -36 || x > ctx.canvas.width + 36 || o.rest > 0) continue;
    const s = light.lit(o.kind === "target" ? assets.target : assets.crates[o.damage ? 1 : 0], "castle");
    const ox = x - (s.width >> 1);
    const oy = ground + 1 - s.height;
    if (o.recoil > 0) {
      const swing = [2, 4, 4, 1, -2, -2, 0, 1, 0, 0][Math.floor((0.48 - o.recoil) * 20)] * o.direction;
      for (let j = 0; j < s.height; j += 2) {
        const dx = Math.round((1 - j / s.height) * swing);
        ctx.drawImage(s, 0, j, s.width, 2, ox + dx, oy + j, s.width, 2);
      }
    } else ctx.drawImage(s, ox, oy);
  }
}

function splinters(ctx: Ctx, o: PracticeObject, x: number, ground: number) {
  const u = Math.floor((0.48 - o.recoil) * 30) / 14;
  const y = ground - (o.kind === "target" ? 24 : 13);
  for (let i = 0; i < (o.rest ? 28 : 12); i++) {
    const side = hash2(i, o.x) - 0.5;
    const dx = Math.round((side * 52 + o.direction * 8) * u);
    const dy = Math.round(u * (40 * u - 13 - 35 * hash2(i, 13)));
    if (y + dy > ground || (u > 0.7 && i % 2)) continue;
    const chip = o.rest && i % 2;
    ctx.fillStyle = chip ? "#643124" : "#ffe783";
    ctx.fillRect(x + dx, y + dy, chip ? 4 : 1, chip ? 3 : 2);
    ctx.fillStyle = chip ? "#d68d4a" : "#fff8ca";
    ctx.fillRect(x + dx, y + dy, chip ? 3 : 1, 1);
  }
  if (u < 0.42) {
    const r = Math.round(2 + Math.sin(u * 7) * 8);
    ctx.fillStyle = "#fff5bd";
    ctx.fillRect(x - r, y - 1, r * 2 + 1, 2);
    ctx.fillRect(x, y - r, 1, r * 2 + 1);
    ctx.fillRect(x - 2, y - 2, 5, 5);
  }
}

export function drawCombat(ctx: Ctx, assets: Assets, combat: CombatController, x: number, origin: number, ground: number) {
  for (const o of combat.objects) if (o.recoil > 0) splinters(ctx, o, o.x + origin, ground);
  if (combat.action !== "royal") return;
  const u = combat.wave;
  const face = combat.direction;
  const tick = Math.floor(combat.elapsed * 24);
  const charge = u < 0;
  const px = x + face * (charge ? 3 : Math.round(combat.waveDistance));
  const py = ground - (charge ? 39 : 21);
  const fade = charge ? clamp(combat.elapsed / 0.42, 0, 1) : clamp(1 - (u - 0.95) * 2.6, 0, 1);
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.86 * fade;
  ctx.drawImage(assets.waveGlow, px - 33, py - 33);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = fade;
  if (u >= 0 && u < 1) {
    const wave = assets.wave[Math.min(9, Math.floor(u * 10))];
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(face, 1);
    ctx.drawImage(wave, -36, -23);
    ctx.restore();
  }
  for (let i = 0; i < 21; i++) {
    const f = (tick + i) % 11 / 11;
    const offset = charge ? (1 - f) * 17 : f * (32 + 27 * hash2(i, 44));
    const dx = charge ? Math.cos(i * 1.7) * offset : u < 1 ? -offset : Math.sin(i * 19) * (u - 1) * 44;
    const dy = charge ? Math.sin(i * 1.7) * offset : Math.cos(i * 11) * (17 + f * 3);
    ctx.fillStyle = i % 2 === 0 ? "#ffea88" : "#89edff";
    ctx.fillRect(px + Math.round(dx) * face, py + Math.round(dy), charge ? 1 : i % 4 + 1, 1);
  }
  if (u >= 1) {
    const r = Math.round(fade * 14);
    ctx.fillStyle = "#fffcca";
    ctx.fillRect(px - r, py - 1, 2 * r + 1, 2);
    ctx.fillRect(px - 1, py - r, 2, 2 * r + 1);
  }
  ctx.globalAlpha = 1;
}
