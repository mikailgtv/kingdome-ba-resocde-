import { print, textWidth } from "../core/letters";
import { hash2 } from "../core/math";
import type { Ctx } from "../core/surface";
import type { Assets } from "../assets/registry";
import type { DynamicLighting } from "../lighting/DynamicLighting";
import { TREASURE, PICKUP_SECONDS, type Collectibles } from "../progression/Collectibles";

function glint(ctx: Ctx, x: number, y: number, r: number) {
  ctx.fillStyle = "#fffbc9";
  ctx.fillRect(x - r, y, 2 * r + 1, 1);
  ctx.fillRect(x, y - r, 1, 2 * r + 1);
}

export function drawTreasure(ctx: Ctx, art: Assets, loot: Collectibles, light: DynamicLighting,
  origin: number, ground: number, t: number) {
  for (const item of TREASURE) {
    const x = item.x + origin;
    if (x < -24 || x > ctx.canvas.width + 24) continue;
    const spent = loot.has(item);
    const phase = hash2(item.x, 15);
    if (item.kind === "cache") {
      const sprite = light.lit(art.chests[spent ? 1 : 0], "castle");
      ctx.drawImage(sprite, x - 13, ground - 21);
      if (spent) continue;
    } else if (spent) continue;

    const height = item.kind === "cache" ? 18 : 17 + Math.round(2 * Math.sin(t * 2.4 + item.x * 0.07));
    const y = ground - height;
    ctx.globalAlpha = 0.52 + 0.35 * light.night + 0.12 * Math.sin(t * 2.2 + phase * 6);
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(art.goldGlow, x - 14, y - 14);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    if (item.kind === "coin") {
      const spin = Math.floor((t * 9 + phase * 6) % 14);
      ctx.drawImage(art.coins[spin < 8 ? spin : 0], x - 6, y - 6);
    }
    const shine = Math.floor((t * 8 + phase * 18) % 18);
    if (shine <= 4) glint(ctx, x + (item.kind === "cache" ? 7 : 4), y - 5, 2 - Math.abs(shine - 2));
  }
}

export function drawRewards(ctx: Ctx, loot: Collectibles, origin: number, ground: number) {
  for (const { item, age } of loot.bursts) {
    const u = Math.floor(age / PICKUP_SECONDS * 20) / 20;
    const x = item.x + origin;
    const y = ground - 40 - Math.round(16 * (1 - (1 - u) ** 3));
    ctx.globalAlpha = Math.min(1, (1 - u) * 3);
    for (let i = 0; i < 10; i++) {
      const dx = (hash2(i, item.x) - 0.5) * u * 45;
      const dy = u * (hash2(i, 82) * 29 + 38) - u ** 2 * 55;
      ctx.fillStyle = i % 2 ? "#ffe78c" : "#ffa539";
      ctx.fillRect(x + Math.round(dx), ground - 20 - Math.round(dy), i % 2 + 1, 2);
    }
    const value = `+${item.value}`;
    const left = x - (textWidth(value) >> 1);
    print(ctx, value, left - 1, y, "#512318");
    print(ctx, value, left + 1, y, "#512318");
    print(ctx, value, left, y - 1, "#512318");
    print(ctx, value, left, y + 1, "#512318");
    print(ctx, value, left, y, "#ffed84");
  }
  ctx.globalAlpha = 1;
}