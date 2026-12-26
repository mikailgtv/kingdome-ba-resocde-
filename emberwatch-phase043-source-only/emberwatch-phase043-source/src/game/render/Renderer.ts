import { buildAssets, type Assets } from "../assets/registry";
import { FOG_WIDTH, paintSky } from "../assets/sky";
import { STRIP } from "../assets/mountains";
import { TERRAIN_OVERHANG } from "../assets/terrain";
import { WIND_FRAMES, type PlantFrames } from "../assets/vegetation";
import { drawButterflies, drawLeaves, drawMotes, drawStars } from "../animation/particles";
import { drawFish } from "../environment/Fish";
import { drawBirds } from "../environment/Birds";
import { drawFireflies } from "../environment/Fireflies";
import { drawSwaying } from "../animation/sprites";
import { wind } from "../animation/wind";
import { DEPTH, WORLD } from "../config";
import { clamp, mod } from "../core/math";
import { rgb } from "../core/pixel";
import type { Knight } from "../character/Knight";
import type { DynamicLighting } from "../lighting/DynamicLighting";
import type { Layer } from "../lighting/palettes";
import { context, type Ctx, type Surface } from "../core/surface";
import { Lighting } from "../lighting/lighting";
import { buildLayout, type Layout, type Prop } from "../world/layout";
import { paintKnightSheet } from "../character/CharacterSprites";
import type { BuildingManager } from "../buildings/BuildingManager";
import type { DefenseSystem } from "../defense/DefenseSystem";
import type { EnemyManager } from "../enemies/EnemyManager";
import type { RiftSystem } from "../enemies/RiftSystem";
import type { VillagerManager } from "../villagers/VillagerManager";
import { drawMarker, type Marker } from "./marker";
import type { CastleProgression } from "../progression/CastleProgression";
import { drawBuildings } from "./buildings";
import { drawEnemies } from "./enemies";
import { drawHeatShimmer, drawAshfall, drawRiftGlow, drawRiftMouths, drawRiftReflections, drawRifts } from "./rifts";
import { drawSettlement, previewCastle } from "./settlement";
import { drawRewards, drawTreasure } from "./treasure";
import { drawCombat, drawPractice } from "./combat";
import { drawVillagers } from "./villagers";
import { Water } from "./water";

/** Rows of each foreground tree hidden below the frame, keeping the playfield readable. */
const FOREGROUND_SINK = 74;

/** Screen row of the walkable surface for a given view height. */
export function groundLine(h: number) {
  // standard views keep the ground low; tall (portrait) views lift it for more reflection
  const fraction = 0.745 - 0.065 * clamp((h - 375) / 150, 0, 1);
  return Math.round(h * fraction);
}

/** Everything that can change from frame to frame. */
export interface Scene {
  /** World x at the centre of the view, already snapped to whole pixels. */
  camX: number;
  /** Seconds of animation time. */
  t: number;
  hour: number;
  light: DynamicLighting;
  knight: Knight;
  kingdom: CastleProgression;
  marker: Marker | null;
  buildings?: BuildingManager;
  villagers?: VillagerManager;
  enemies?: EnemyManager;
  defense?: DefenseSystem;
  rifts?: RiftSystem;
  selectedSiteId?: string | null;
  birdScatter?: number;
  /** 0..1 magnitude of the current demon-impact screen shake. */
  shake?: number;
}

const LEAVES = ["#d28a38", "#a6bd55", "#759e43", "#ebb552"].map((c) => rgb(c));

export class Renderer {
  private assets: Assets = buildAssets();
  private layout: Layout = buildLayout();
  private lighting = new Lighting();
  private water = new Water();
  private skyTile: Surface | null = null;
  private skyPattern: CanvasPattern | null = null;
  private skyVersion = -1;
  // a quarter of the grass stands in front of the knight so he is in the meadow, not on it
  private grassBack = this.layout.grass.filter((_, i) => i % 4 !== 0);
  private grassFront = this.layout.grass.filter((_, i) => i % 4 === 0);
  private knightVisual = 0;

  castlePreview(target: Surface, level: number) {
    previewCastle(this.assets.castles[level - 1], target);
  }

  castleSize(level: number) {
    return this.assets.castles[level - 1];
  }

  render(canvas: Surface, scene: Scene) {
    const { t, light, knight, kingdom } = scene;
    const ctx = context(canvas);
    const w = canvas.width;
    const h = canvas.height;
    const G = groundLine(h);
    // Brief camera shake when a heavy demon lands or smashes the ground.
    const shake = scene.shake ?? 0;
    const cam = Math.round(scene.camX + (shake > 0.02 ? Math.sin(t * 61) * shake * 2.4 : 0));
    const A = this.assets;
    const L = this.layout;
    const lit = (s: Surface, layer: Layer) => light.lit(s, layer);

    this.sky(ctx, w, h, G, light);
    drawStars(ctx, w, G - 30, scene.hour, t, light.stars);

    // ── sun and moon ride the same arc across the view ──
    const drift = (cam - WORLD.castleX) * 0.012;
    const height = Math.min(245, G - 36);
    const arcX = (p: number) => Math.round(w * (0.02 + 0.96 * p) - drift);
    const arcY = (p: number) => Math.round(G - 16 - Math.pow(Math.max(0, Math.sin(Math.PI * p)), 0.8) * height);
    const sunP = light.sunProgress;
    const sunStrength = clamp(Math.min(sunP, 1 - sunP) * 16, 0, 1);
    const sunUp = sunStrength > 0;
    const sunX = arcX(clamp(sunP, 0, 1));
    const sunY = arcY(clamp(sunP, 0, 1));
    const moonP = light.moonProgress;
    const moonUp = moonP < 1;
    const moonX = arcX(moonP);
    const moonY = arcY(moonP);
    this.lighting.emberGlow(ctx, sunX, Math.min(G - 40, sunY + 20), light.ember);
    if (moonUp) this.lighting.moon(ctx, A.moon, moonX, moonY, clamp(Math.min(moonP, 1 - moonP) * 14, 0, 1));
    if (sunUp) {
      ctx.globalAlpha = sunStrength;
      this.lighting.sun(ctx, sunX, sunY, light.sunColour);
      ctx.globalAlpha = 1;
    }

    // ── sky life ──
    // tall (portrait or zoomed-out) views get extra cloud decks in the upper sky
    for (let y = G - 320, i = 1; y > -40; y -= 135, i++) this.clouds(ctx, light, w, cam, t, y, 0.01, 1.5 + i * 0.6, i * 2, 0.75);
    this.clouds(ctx, light, w, cam, t, G - 196, 0.02, 2.2, 0, 0.92);
    this.strip(ctx, lit(A.mountains.far, "mountainFar"), w, cam, DEPTH.mountainFar, G - 8, 190);
    this.clouds(ctx, light, w, cam, t, G - 118, 0.07, 4.5, 3, 0.72);
    drawBirds(ctx, A.birds, w, G, cam, t, light.daylight, scene.birdScatter ?? 1);
    this.strip(ctx, lit(A.mountains.mid, "mountainMid"), w, cam, DEPTH.mountainMid, G - 4, 610);
    this.mist(ctx, w, G - 58, 46, 0.2 * light.mistAlpha, light.mistColour);
    this.strip(ctx, lit(A.mountains.near, "mountainNear"), w, cam, DEPTH.mountainNear, G, 87);
    // horizon light spills over the ridges
    this.lighting.emberGlow(ctx, sunX, Math.min(G - 40, sunY + 20), light.ember * 0.3);

    // ── forest depths ──
    this.strip(ctx, lit(A.forests.far, "forestFar"), w, cam, DEPTH.forestFar, G, 0);
    this.mist(ctx, w, G - 30, 30, 0.16 * light.mistAlpha, light.mistColour);
    this.fogBank(ctx, light, 0, w, cam, t, DEPTH.forestFar, G + 4, 3.2, 0.9);
    this.strip(ctx, lit(A.forests.mid, "forestMid"), w, cam, DEPTH.forestMid, G + 1, 300);
    this.clearing(ctx, w, G, cam, light.mistColour);
    this.strip(ctx, lit(A.forests.near, "forestNear"), w, cam, DEPTH.forestNear, G + 6, 520, cam);
    this.fogBank(ctx, light, 1, w, cam, t, DEPTH.forestNear, G + 4, 5, 0.75);

    for (const p of L.trees) {
      const s = A.trees[p.variant];
      const x = this.screenX(p.x, cam, DEPTH.brush, w);
      if (x + s.width < -10 || x - s.width > w + 10) continue;
      drawSwaying(ctx, lit(s, "trees"), x - (s.width >> 1), G - s.height + 2 + p.dy, t, p.phase, 2.2);
    }
    this.props(ctx, light, "trees", L.bushes, A.bushes, cam, DEPTH.brush, w, G + 3);

    // ── playfield ──
    const castle = this.castleSize(kingdom.level);
    const origin = Math.round(w / 2) - cam;
    const centre = origin + WORLD.castleX;
    const cx = centre - (castle.width >> 1);
    const cy = G - castle.height + 1;
    drawSettlement(ctx, A.castles, kingdom, light, this.lighting, centre, G, t);

    this.strip(ctx, lit(A.terrain, "terrain"), w, cam, 1, G - TERRAIN_OVERHANG + A.terrain.height, 0);

    // ── infernal rifts: cracks burned into the terrain, with lava, fire and embers ──
    if (scene.rifts) {
      // Active gates pull a veil of ash-dark over the sky behind them.
      const darken = scene.rifts.skyDarken;
      if (darken > 0.02) {
        ctx.globalAlpha = darken * 0.4;
        ctx.fillStyle = "#0b0714";
        ctx.fillRect(0, 0, w, G);
        ctx.globalAlpha = 1;
      }
      drawRifts(ctx, A, scene.rifts, light, origin, G, t);
    }

    // ── shadows lean away from the light and lengthen as it sinks ──
    const moonStrength = moonUp ? clamp(Math.sin(Math.PI * moonP) * 3, 0, 1) : 0;
    const side = (1 - sunP * 2) * sunStrength + (1 - moonP * 2) * moonStrength;
    const low = Math.pow(Math.abs(side), 2.5);
    const cast = 0.6 + 0.4 * sunStrength;
    const shadow = (x: number, width: number, tall: number) => {
      const extra = low * tall * 0.75;
      this.lighting.shadow(ctx, x + Math.sign(side) * extra * 0.5 + side * 12, G, width + extra, cast);
    };
    shadow(centre, castle.width - 6, castle.height - 20);
    for (const q of L.trees) {
      const x = this.screenX(q.x, cam, DEPTH.brush, w);
      if (x > -130 && x < w + 130) shadow(x, A.trees[q.variant].width * 0.7, 80);
    }

    this.props(ctx, light, "terrain", L.rocks, A.rocks, cam, 1, w, G + 2);
    this.plants(ctx, light, "terrain", L.ferns, A.ferns, cam, 1, w, G + 2, t);
    this.plants(ctx, light, "terrain", L.tall, A.tall, cam, 1, w, G + 2, t);
    this.plants(ctx, light, "terrain", this.grassBack, A.grass, cam, 1, w, G + 2, t);
    this.plants(ctx, light, "terrain", L.flowers, A.flowers, cam, 1, w, G + 2, t);
    if (!kingdom.building && cx < w + 80 && cx + castle.width > -80) {
      this.lighting.castleLights(ctx, castle, cx, cy, t, light.night);
    }
    if (scene.buildings) {
      drawBuildings(ctx, A, scene.buildings, light, this.lighting, origin, G, t, scene.selectedSiteId ?? null);
    }
    drawTreasure(ctx, A, kingdom.treasures, light, origin, G, t);
    drawPractice(ctx, A, light, knight.combat, origin, G);
    if (scene.villagers) drawVillagers(ctx, A, scene.villagers, light, origin, G);

    // Rebuild the knight sprite sheet only when equipment visuals actually upgrade.
    if (knight.stats.visualVersion !== this.knightVisual) {
      this.knightVisual = knight.stats.visualVersion;
      A.knight = paintKnightSheet({
        sword: knight.stats.sword,
        shield: knight.stats.shield,
        armor: knight.stats.armor,
      });
    }

    // ── the knight ──
    if (scene.marker) drawMarker(ctx, scene.marker, this.screenX(scene.marker.x, cam, 1, w), G);
    const kx = this.screenX(knight.x, cam, 1, w);
    if (kx > -40 && kx < w + 40) {
      this.lighting.contactShadow(ctx, kx, G + 1, side, low, cast);
      knight.draw(ctx, A.knight, kx, G + 1, light);
    }
    if (scene.enemies && scene.defense) {
      drawEnemies(ctx, A, scene.enemies, scene.defense, light, origin, G, t);
    }
    this.plants(ctx, light, "terrain", this.grassFront, A.grass, cam, 1, w, G + 3, t);
    drawCombat(ctx, A, knight.combat, kx, origin, G);
    // Foreground fissure lips hide the lower half of climbing demons
    if (scene.rifts) drawRiftMouths(ctx, A, scene.rifts, light, origin, G, t);
    if (scene.rifts) drawRiftGlow(ctx, A, scene.rifts, origin, G, t);
    if (scene.rifts) drawHeatShimmer(ctx, scene.rifts, origin, G, t);
    drawButterflies(ctx, w, G, cam, t, light.daylight);
    drawFireflies(ctx, w, G, cam, t, clamp((light.night - 0.45) * 1.8, 0, 1), this.lighting.firefly);

    // ── water & foreground ──
    const waterTop = G + WORLD.bankDepth;
    this.water.draw(ctx, canvas, w, h, waterTop, cam, t, light, {
      x: moonStrength > 0 ? moonX : sunX,
      strength: moonStrength * 0.95 + sunStrength * (0.25 + light.ember * 0.6),
      colour: moonStrength > 0 ? "#e4efff" : light.sunColour,
    });
    drawFish(ctx, A.fish, light, origin, waterTop, h - waterTop, t);
    // Active rifts paint wobbling red reflections across the water.
    if (scene.rifts) drawRiftReflections(ctx, scene.rifts, origin, waterTop, h - waterTop, t);

    this.props(ctx, light, "foreground", L.waterRocks, A.waterRocks, cam, DEPTH.foreground, w, h - 4);
    this.plants(ctx, light, "foreground", L.reeds, A.reeds, cam, DEPTH.foreground, w, h + 2, t);
    for (const q of L.foregroundTrees) {
      const s = A.foregroundTrees[q.variant];
      const x = this.screenX(q.x, cam, DEPTH.foreground, w);
      if (x + s.width < 0 || x - s.width > w) continue;
      // let the knight stay visible while he passes behind
      ctx.globalAlpha = clamp((Math.abs(x - kx) - s.width * 0.2) / (s.width * 0.45), 0.3, 1);
      drawSwaying(ctx, lit(s, "foreground"), x - (s.width >> 1), h - s.height + FOREGROUND_SINK, t, q.phase, 3);
      ctx.globalAlpha = 1;
    }

    // ── atmosphere ──
    drawLeaves(ctx, w, G, cam, t, LEAVES.map((c) => light.litColour(c, "trees")));
    drawMotes(ctx, w, G, cam, t, light.daylight);
    if (scene.rifts) drawAshfall(ctx, scene.rifts, G, t, light.night);
    if (sunUp) {
      const strength = clamp(Math.min(sunP, 1 - sunP) * 10, 0, 1) * (0.9 + light.ember * 0.7);
      this.lighting.rays(ctx, sunX, sunY, G + 4, t, light.sunColour, strength, clamp(side * 2.2, -1, 1));
    }
    this.lighting.grade(ctx, w, h);
    drawRewards(ctx, kingdom.treasures, origin, G);
  }

  private sky(ctx: Ctx, w: number, h: number, G: number, light: DynamicLighting) {
    if (!this.skyTile || this.skyTile.height !== h || this.skyVersion !== light.skyVersion) {
      this.skyTile = paintSky(4, h, G - 40, light.skyStops());
      this.skyPattern = ctx.createPattern(this.skyTile, "repeat");
      this.skyVersion = light.skyVersion;
    }
    ctx.fillStyle = this.skyPattern!;
    ctx.fillRect(0, 0, w, h);
  }

  private fogBank(ctx: Ctx, light: DynamicLighting, i: number, w: number, cam: number, t: number, depth: number, bottom: number, speed: number, alpha: number) {
    if (light.fog < 0.02) return;
    const s = light.lit(this.assets.fog[i], "fog");
    ctx.globalAlpha = Math.min(1, light.fog * alpha);
    const offset = mod(Math.round(cam * depth - t * speed), FOG_WIDTH);
    for (let x = -offset; x < w; x += FOG_WIDTH) ctx.drawImage(s, x, bottom - s.height);
    ctx.globalAlpha = 1;
  }

  private screenX(x: number, cam: number, depth: number, w: number) {
    return Math.round((x - cam) * depth + w / 2);
  }

  /** Tiles a seamless strip so its bottom edge sits on `bottom`. */
  private strip(ctx: Ctx, s: Surface, w: number, cam: number, depth: number, bottom: number, phase: number, clearAt?: number) {
    const offset = mod(Math.round(cam * depth - w / 2 + phase), STRIP);
    if (clearAt === undefined) {
      for (let x = -offset; x < w; x += STRIP) ctx.drawImage(s, x, bottom - s.height);
      return;
    }
    // the nearest forest thins to low undergrowth behind the castle
    const centre = this.screenX(WORLD.castleX, clearAt, DEPTH.forestNear, w);
    const slice = 16;
    for (let x = -mod(offset, slice); x < w; x += slice) {
      const d = Math.abs(x + slice / 2 - centre);
      const sink = Math.round(clamp((210 - d) / 80, 0, 1) * 58);
      const sx = mod(x + offset, STRIP);
      ctx.drawImage(s, sx, 0, slice, s.height, x, bottom - s.height + sink, slice, s.height);
    }
  }

  /** Sunlit haze that separates the castle from the woods behind it. */
  private clearing(ctx: Ctx, w: number, G: number, cam: number, colour: string) {
    const centre = this.screenX(WORLD.castleX, cam, DEPTH.forestMid, w);
    ctx.fillStyle = colour;
    ctx.globalAlpha = 0.055;
    for (let i = 0; i < 5; i++) {
      const half = 200 - i * 24;
      ctx.fillRect(centre - half, G - 24 - i * 7, half * 2, 24 + i * 7);
    }
    ctx.globalAlpha = 1;
  }

  private mist(ctx: Ctx, w: number, y: number, height: number, alpha: number, colour: string) {
    ctx.fillStyle = colour;
    const bands = 5;
    for (let i = 0; i < bands; i++) {
      ctx.globalAlpha = (alpha * (i + 1)) / bands;
      ctx.fillRect(0, y + Math.round((i * height) / bands), w, Math.ceil(height / bands));
    }
    ctx.globalAlpha = 1;
  }

  private clouds(ctx: Ctx, light: DynamicLighting, w: number, cam: number, t: number, y: number, depth: number, speed: number, first: number, alpha: number) {
    const list = this.assets.clouds;
    const span = Math.max(960, w + 240);
    const count = Math.ceil(span / 175);
    ctx.globalAlpha = alpha;
    for (let i = 0; i < count; i++) {
      const s = list[(i + first) % list.length];
      const x = mod((i * span) / count + first * 61 + t * speed - cam * depth, span) - 200;
      const dy = [0, 26, -14, 14, -4, 34][(i + first) % 6];
      ctx.drawImage(light.lit(s, "clouds"), Math.round(x), Math.round(y + dy - s.height / 2));
    }
    ctx.globalAlpha = 1;
  }

  private props(ctx: Ctx, light: DynamicLighting, layer: Layer, props: Prop[], sprites: Surface[], cam: number, depth: number, w: number, bottom: number) {
    for (const p of props) {
      const s = sprites[p.variant % sprites.length];
      const x = this.screenX(p.x, cam, depth, w) - (s.width >> 1);
      if (x > w || x + s.width < 0) continue;
      ctx.drawImage(light.lit(s, layer), x, bottom - s.height);
    }
  }

  private plants(ctx: Ctx, light: DynamicLighting, layer: Layer, props: Prop[], frames: PlantFrames[], cam: number, depth: number, w: number, bottom: number, t: number) {
    for (const p of props) {
      const set = frames[p.variant % frames.length];
      const x = this.screenX(p.x, cam, depth, w) - (set[0].width >> 1);
      if (x > w || x + set[0].width < 0) continue;
      const f = clamp(Math.round(wind(p.x, t) * 2.4 + 2), 0, WIND_FRAMES - 1);
      ctx.drawImage(light.lit(set[f], layer), x, bottom - set[f].height);
    }
  }
}
