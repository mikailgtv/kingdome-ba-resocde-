import { drawFlag } from "../animation/sprites";
import { drawSmoke } from "../animation/particles";
import type { CastleAsset } from "../assets/castle";
import { CRIMSON, GOLD } from "../assets/palette";
import { clamp, hash2 } from "../core/math";
import { rgb } from "../core/pixel";
import { context, createSurface, type Ctx, type Surface } from "../core/surface";
import type { DynamicLighting } from "../lighting/DynamicLighting";
import type { Lighting } from "../lighting/lighting";
import type { CastleProgression } from "../progression/CastleProgression";

const SMOKE = [rgb("#d8d5d4"), rgb("#eef0ee")];
const FLAG = [...CRIMSON, GOLD[2]];

/** Nearest-neighbour miniature of the actual next tier, not a different illustration. */
export function previewCastle(asset: CastleAsset, target: Surface) {
  const stage = createSurface(320, 216);
  const ctx = context(stage);
  const ox = 160 - (asset.width >> 1);
  const oy = 216 - asset.height;
  ctx.drawImage(asset.surface, ox, oy);
  const colours = FLAG.map(c => `rgb(${c & 255},${(c >>> 8) & 255},${(c >>> 16) & 255})`);
  for (const f of asset.flags) drawFlag(ctx, f.x + ox, f.y + oy, f.length, f.size, 0.8, 0, colours);
  target.width = 160;
  target.height = 108;
  context(target).drawImage(stage, 0, 0, 160, 108);
}

function paint(ctx: Ctx, castle: CastleAsset, light: DynamicLighting, centre: number, ground: number, t: number) {
  const cx = centre - (castle.width >> 1);
  const cy = ground - castle.height + 1;
  ctx.drawImage(light.lit(castle.surface, "castle"), cx, cy);
  ctx.drawImage(castle.emissive, cx, cy);
  const young = light.litColour(SMOKE[0], "clouds");
  const old = light.litColour(SMOKE[1], "clouds");
  for (const c of castle.chimneys) drawSmoke(ctx, cx + c.x, cy + c.y, t, young, old);
  const cloth = FLAG.map(c => light.litColour(c, "castle"));
  castle.flags.forEach((f, i) => drawFlag(ctx, cx + f.x, cy + f.y, f.length, f.size, t, i * 1.3, cloth));
}

export function drawSettlement(ctx: Ctx, sites: CastleAsset[], kingdom: CastleProgression, light: DynamicLighting,
  lighting: Lighting, centre: number, ground: number, t: number) {
  const castle = sites[kingdom.level - 1];
  if (Math.abs(centre - ctx.canvas.width / 2) > ctx.canvas.width / 2 + castle.width / 2 + 80) return;
  if (!kingdom.building) {
    paint(ctx, castle, light, centre, ground, t);
    return;
  }

  // Build from the foundation upwards, with a trail of gilded construction sparks.
  const old = sites[kingdom.level - 2];
  const u = Math.min(1, kingdom.progress * 1.16);
  const sweep = Math.round((castle.height + 12) * u * u * (3 - 2 * u));
  const edge = ground + 1 - sweep;
  for (const layer of [old, castle]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, edge, ctx.canvas.width, layer === old ? -320 : 320);
    ctx.clip();
    paint(ctx, layer, light, centre, ground, t);
    lighting.castleLights(ctx, layer, centre - (layer.width >> 1), ground + 1 - layer.height, t, light.night);
    ctx.restore();
  }
  const step = Math.floor(kingdom.progress * 32);
  for (let i = 0; i < 88; i++) {
    const offset = (step + i) % 10;
    const x = Math.round(centre + (hash2(i, step - offset) - 0.5) * castle.width * (1.1 - 0.77 * u));
    const y = Math.min(ground, edge + Math.round(hash2(i, 9) * 28) - offset * 3);
    ctx.globalAlpha = clamp(Math.min(1 - offset * 0.1, kingdom.progress * 10, (1 - kingdom.progress) * 6), 0, 1);
    ctx.fillStyle = i % 3 ? "#ffd355" : "#fffbc0";
    if (i % 8 === 0) ctx.fillRect(x - 2, y, 5, 1);
    ctx.fillRect(x, y - 1, 1, i % 8 === 0 ? 5 : 2);
  }
  ctx.globalAlpha = 1;
}