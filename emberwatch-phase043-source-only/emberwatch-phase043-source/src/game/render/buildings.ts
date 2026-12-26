import { drawFlag } from "../animation/sprites";
import { drawSmoke } from "../animation/particles";
import { CRIMSON, GOLD } from "../assets/palette";
import type { Assets } from "../assets/registry";
import { BUILD_SITES } from "../buildings/BuildingConfig";
import type { BuildingInstance, BuildingManager } from "../buildings/BuildingManager";
import { clamp, hash2 } from "../core/math";
import { rgb } from "../core/pixel";
import type { Ctx } from "../core/surface";
import type { DynamicLighting } from "../lighting/DynamicLighting";
import type { Lighting } from "../lighting/lighting";

const SMOKE = [rgb("#d8d5d4"), rgb("#eef0ee")];
const FLAG = [...CRIMSON, GOLD[2]];

function drawScaffold(ctx: Ctx, x: number, ground: number, w: number, h: number, phase: number) {
  const half = w >> 1;
  ctx.fillStyle = "#65392a";
  ctx.fillRect(x - half - 2, ground - h, 2, h);
  ctx.fillRect(x + half, ground - h, 2, h);
  ctx.fillStyle = "#8b5635";
  for (let y = ground - 10; y > ground - h; y -= 12) {
    ctx.fillRect(x - half - 3, y, w + 6, 2);
  }
  // Dust and wood-chip particles while actively under construction
  const tick = Math.floor(phase * 12);
  for (let i = 0; i < 8; i++) {
    const u = ((tick + i * 3) % 10) / 10;
    const px = x + Math.round((hash2(i, tick - Math.floor(u * 10)) - 0.5) * w);
    const py = ground - 6 - Math.round(u * h * 0.85);
    ctx.globalAlpha = (1 - u) * 0.8;
    ctx.fillStyle = i % 2 ? "#e8d6b0" : "#b07a45";
    ctx.fillRect(px, py, i % 3 === 0 ? 2 : 1, 1);
  }
  ctx.globalAlpha = 1;
}

function drawHealthBar(ctx: Ctx, x: number, y: number, hp: number, maxHp: number, width = 26) {
  const ratio = clamp(hp / Math.max(1, maxHp), 0, 1);
  const left = x - (width >> 1);
  ctx.fillStyle = "#16101d";
  ctx.fillRect(left - 1, y - 1, width + 2, 5);
  ctx.fillStyle = "#4a222a";
  ctx.fillRect(left, y, width, 3);
  ctx.fillStyle = ratio > 0.6 ? "#65b84f" : ratio > 0.3 ? "#f0b43c" : "#df4646";
  ctx.fillRect(left, y, Math.round(width * ratio), 3);
}

function drawCracks(ctx: Ctx, x: number, ground: number, w: number, h: number, ratio: number) {
  if (ratio > 0.68) return;
  ctx.fillStyle = "#1b1421";
  const count = ratio < 0.35 ? 6 : 3;
  for (let i = 0; i < count; i++) {
    const cx = x - (w >> 2) + ((i * 11) % Math.max(6, w >> 1));
    const cy = ground - 6 - ((i * 13) % Math.max(8, h - 10));
    ctx.fillRect(cx, cy, 1, 4);
    ctx.fillRect(cx + 1, cy + 3, 2, 1);
    if (ratio < 0.35) ctx.fillRect(cx - 1, cy + 1, 1, 3);
  }
}

export function drawBuildings(
  ctx: Ctx,
  assets: Assets,
  buildings: BuildingManager,
  light: DynamicLighting,
  lighting: Lighting,
  origin: number,
  ground: number,
  t: number,
  selectedSiteId: string | null,
) {
  const cloth = FLAG.map(c => light.litColour(c, "castle"));
  const young = light.litColour(SMOKE[0], "clouds");
  const old = light.litColour(SMOKE[1], "clouds");

  for (const site of BUILD_SITES) {
    const sx = origin + site.x;
    if (sx < -90 || sx > ctx.canvas.width + 90) continue;
    const b: BuildingInstance | undefined = buildings.atSite(site.id);

    if (!b) {
      const marker = assets.markers[site.recommended];
      ctx.drawImage(light.lit(marker, "castle"), sx - (marker.width >> 1), ground - marker.height + 2);
      if (selectedSiteId === site.id) {
        ctx.fillStyle = "#ffe88a";
        ctx.fillRect(sx - 10, ground + 1, 20, 1);
      }
      continue;
    }

    if (b.ruined) {
      const ruins = assets.ruins[clamp(b.level - 1, 0, 2)];
      ctx.drawImage(light.lit(ruins, "castle"), sx - (ruins.width >> 1), ground - ruins.height + 2);
      // Destruction dust puff
      if (b.destroyAge < 1.2) {
        const u = b.destroyAge / 1.2;
        ctx.globalAlpha = (1 - u) * 0.7;
        ctx.fillStyle = "#c8b89c";
        for (let i = 0; i < 10; i++) {
          const dx = Math.round((hash2(i, b.x) - 0.5) * 44 * u);
          const dy = Math.round(u * 26 + hash2(i, 7) * 14);
          ctx.fillRect(sx + dx, ground - dy, 3, 2);
        }
        ctx.globalAlpha = 1;
      }
      continue;
    }

    const sprite = assets.buildings[b.kind][clamp(b.level - 1, 0, 2)];
    const shake = b.hitFlash > 0 ? (Math.floor(b.hitFlash * 40) % 2 ? 1 : -1) : 0;
    const bx = sx - (sprite.width >> 1) + shake;
    const by = ground - sprite.height + 2;

    if (b.progress < 1) {
      // Visible staged rising silhouette + timber scaffolding
      const stageH = Math.max(8, Math.round(sprite.height * b.progress));
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx - 2, ground + 2 - stageH, sprite.width + 4, stageH + 2);
      ctx.clip();
      ctx.drawImage(light.lit(sprite.surface, "castle"), bx, by);
      ctx.restore();
      drawScaffold(ctx, sx, ground + 1, sprite.width, Math.max(18, stageH + 8), b.dustPhase);
      drawHealthBar(ctx, sx, ground - stageH - 12, Math.round(b.progress * 100), 100, 24);
      continue;
    }

    ctx.drawImage(light.lit(sprite.surface, "castle"), bx, by);
    ctx.drawImage(sprite.emissive, bx, by);
    for (const c of sprite.chimneys) drawSmoke(ctx, bx + c.x, by + c.y, t, young, old);
    sprite.flags.forEach((f, i) => drawFlag(ctx, bx + f.x, by + f.y, f.length, f.size, t, i * 1.4 + b.x * 0.01, cloth));
    drawCracks(ctx, sx, ground, sprite.width, sprite.height, b.hp / b.maxHp);

    // Nighttime defensive fires & warm torches
    if (sprite.torches.length > 0) {
      lighting.torchesOnly(ctx, sprite.torches, bx, by, t, light.night);
    }

    if (b.hp < b.maxHp || selectedSiteId === b.siteId) {
      drawHealthBar(ctx, sx, by - 7, b.hp, b.maxHp, Math.min(34, sprite.width - 6));
    }
  }
}
