import type { Assets } from "../assets/registry";
import { VILLAGER_FRAME, type VillagerClip } from "../assets/villagers";
import { hash2 } from "../core/math";
import type { Ctx } from "../core/surface";
import type { DynamicLighting } from "../lighting/DynamicLighting";
import type { Villager, VillagerManager } from "../villagers/VillagerManager";

function clipFor(v: Villager): VillagerClip {
  if (v.state === "carry") return "carry";
  if (v.state === "work" || v.state === "attack") return "work";
  if (v.state === "move" || v.state === "patrol" || v.state === "flee") return "walk";
  return "idle";
}

export function drawVillagers(
  ctx: Ctx,
  assets: Assets,
  villagers: VillagerManager,
  light: DynamicLighting,
  origin: number,
  ground: number,
) {
  for (const v of villagers.list) {
    const sx = Math.round(origin + v.x);
    if (sx < -32 || sx > ctx.canvas.width + 32) continue;
    const clip = clipFor(v);
    const rate = clip === "work" ? 7 : clip === "walk" || clip === "carry" ? 8 : 3;
    const cel = Math.floor(v.animTime * rate) % 4;
    const set = assets.villagers[v.role][clip];
    const sprite = v.facing >= 0 ? set.right[cel] : set.left[cel];
    const footY = ground - v.yOffset + 1;

    // Ground contact shadow (only when on ground)
    if (v.yOffset === 0) {
      ctx.fillStyle = "#101a28";
      ctx.globalAlpha = 0.32;
      ctx.fillRect(sx - 5, ground, 11, 2);
      ctx.globalAlpha = 1;
    }

    if (v.hurtTimer > 0 && Math.floor(v.hurtTimer * 24) % 2 === 0) ctx.globalAlpha = 0.65;
    ctx.drawImage(light.lit(sprite, "knight"), sx - VILLAGER_FRAME.anchorX, footY - VILLAGER_FRAME.h);
    ctx.globalAlpha = 1;

    // Work particles (wood chips for lumberjacks, stone sparks for quarry workers)
    if (v.state === "work" && (v.role === "lumberjack" || v.role === "worker") && cel === 2) {
      ctx.fillStyle = v.role === "lumberjack" ? "#c89048" : "#d8d4cc";
      for (let i = 0; i < 3; i++) {
        const px = sx + v.facing * (7 + i * 2);
        const py = footY - 12 - Math.round(hash2(i, Math.floor(v.animTime * 8)) * 6);
        ctx.fillRect(px, py, 2, 1);
      }
    }

    // Brief alert / panic "!" when reacting to nearby enemies
    if (v.alertTimer > 0 && (v.state === "flee" || v.state === "attack")) {
      ctx.fillStyle = v.state === "flee" ? "#ff6b52" : "#ffe066";
      ctx.fillRect(sx, footY - 31, 2, 4);
      ctx.fillRect(sx, footY - 26, 2, 1);
    }

    // Guard / villager HP bar when injured
    if (v.hp < v.maxHp) {
      const w = 14;
      ctx.fillStyle = "#16101d";
      ctx.fillRect(sx - 8, footY - 29, w + 2, 4);
      ctx.fillStyle = "#5ad460";
      ctx.fillRect(sx - 7, footY - 28, Math.round((w * v.hp) / v.maxHp), 2);
    }
  }
}
