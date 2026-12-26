import { PixelBuffer, rgb, type Color } from "../core/pixel";
import type { Surface } from "../core/surface";
import { CRIMSON, GOLD, LEAF_RAMPS, ROCK, STONE, WOOD } from "./palette";
import type { VillagerRole } from "../villagers/VillagerConfig";

export const VILLAGER_FRAME = { w: 30, h: 34, anchorX: 15 };
const INK = rgb("#161a2c");
const SKIN = [rgb("#c98d68"), rgb("#efc19d")];

interface RolePalette {
  tunic: [Color, Color];
  hat: [Color, Color];
  accent: Color;
}

const PALETTES: Record<VillagerRole, RolePalette> = {
  worker: { tunic: [WOOD[2], WOOD[3]], hat: [WOOD[1], WOOD[4]], accent: STONE[5] },
  lumberjack: { tunic: [LEAF_RAMPS.oak[2], LEAF_RAMPS.oak[3]], hat: [CRIMSON[1], CRIMSON[2]], accent: WOOD[4] },
  farmer: { tunic: [rgb("#a67b34"), rgb("#dbb256")], hat: [GOLD[1], GOLD[2]], accent: rgb("#e8e1c8") },
  archer: { tunic: [LEAF_RAMPS.pine[2], LEAF_RAMPS.pine[3]], hat: [LEAF_RAMPS.pine[1], LEAF_RAMPS.pine[3]], accent: WOOD[4] },
  guard: { tunic: [rgb("#1d3266"), rgb("#3659a3")], hat: [STONE[3], STONE[6]], accent: GOLD[2] },
};

export type VillagerClip = "idle" | "walk" | "work" | "carry";

function paintFrame(role: VillagerRole, clip: VillagerClip, f: number): PixelBuffer {
  const b = new PixelBuffer(VILLAGER_FRAME.w, VILLAGER_FRAME.h);
  const cx = VILLAGER_FRAME.anchorX;
  const G = VILLAGER_FRAME.h - 1;
  const pal = PALETTES[role];
  const stride = clip === "walk" || clip === "carry" ? [-3, 0, 3, 0][f % 4] : 0;
  const bob = (clip === "walk" || clip === "carry") && f % 2 === 1 ? -1 : clip === "idle" && f >= 2 ? 1 : 0;
  const workSwing = clip === "work" ? [0, -4, 4, 1][f % 4] : 0;
  const bodyY = G - 18 + bob;

  // Back leg
  b.rect(cx - 2 - Math.round(stride * 0.7), G - 7, 3, 6, WOOD[1]);
  b.rect(cx - 2 - Math.round(stride * 0.7), G - 2, 4, 2, WOOD[0]);
  // Front leg
  b.rect(cx + Math.round(stride * 0.7), G - 7, 3, 6, role === "guard" ? STONE[3] : WOOD[2]);
  b.rect(cx + Math.round(stride * 0.7), G - 2, 4, 2, WOOD[1]);

  // Cloak for archer / guard
  if (role === "archer" || role === "guard") {
    b.rect(cx - 6, bodyY + 1, 4, 11, role === "guard" ? CRIMSON[1] : LEAF_RAMPS.pine[1]);
    b.rect(cx - 5, bodyY + 2, 2, 9, role === "guard" ? CRIMSON[2] : LEAF_RAMPS.pine[2]);
  }

  // Torso tunic
  b.rect(cx - 4, bodyY, 8, 10, pal.tunic[0]);
  b.rect(cx - 3, bodyY + 1, 5, 8, pal.tunic[1]);
  b.rect(cx - 4, bodyY + 7, 8, 2, WOOD[1]); // belt
  b.set(cx, bodyY + 7, pal.accent);

  // Collar & Head (compact 6x5 proportions matching the knight's silhouette)
  b.rect(cx - 3, bodyY - 1, 6, 2, WOOD[1]);
  b.rect(cx - 3, bodyY - 6, 6, 5, SKIN[1]);
  b.rect(cx - 3, bodyY - 6, 2, 5, SKIN[0]);
  b.set(cx + 1, bodyY - 4, INK); // eye
  b.set(cx + 1, bodyY - 2, SKIN[0]); // jaw shade

  // Distinct role headgear
  if (role === "farmer") {
    // Wide straw sunhat with crimson band
    b.rect(cx - 6, bodyY - 7, 12, 2, pal.hat[1]);
    b.rect(cx - 4, bodyY - 9, 8, 2, pal.hat[1]);
    b.rect(cx - 3, bodyY - 9, 5, 1, GOLD[3]);
    b.rect(cx - 4, bodyY - 7, 8, 1, CRIMSON[2]);
  } else if (role === "guard") {
    // Steel kettle helmet + gold brow trim
    b.rect(cx - 4, bodyY - 9, 8, 4, pal.hat[0]);
    b.rect(cx - 3, bodyY - 9, 5, 2, pal.hat[1]);
    b.rect(cx - 4, bodyY - 5, 9, 1, GOLD[2]);
  } else if (role === "archer") {
    // Pointed ranger hood with trailing cowl
    b.rect(cx - 5, bodyY - 8, 9, 3, pal.hat[0]);
    b.rect(cx - 4, bodyY - 9, 7, 2, pal.hat[1]);
    b.rect(cx - 6, bodyY - 6, 3, 5, pal.hat[0]);
  } else {
    // Wool cap + side hair tufts
    b.rect(cx - 4, bodyY - 8, 8, 3, pal.hat[0]);
    b.rect(cx - 3, bodyY - 9, 6, 2, pal.hat[1]);
    b.rect(cx - 3, bodyY - 5, 1, 3, WOOD[1]);
  }

  // Front arm & tool / weapon
  const ax = cx + 2;
  const ay = bodyY + 3;
  if (clip === "carry") {
    b.rect(ax - 1, ay - 2, 4, 3, SKIN[1]);
    // Carried resource bundle
    const bundleC = role === "lumberjack" ? WOOD[3] : role === "farmer" ? GOLD[2] : STONE[4];
    b.rect(cx + 2, ay - 5, 6, 5, bundleC);
    b.rect(cx + 3, ay - 5, 4, 2, GOLD[3]);
  } else if (role === "archer") {
    // Curved bow + arrow
    const draw = clip === "work" && (f === 1 || f === 2) ? 1 : 0;
    b.rect(ax, ay, 4, 2, SKIN[1]);
    b.line(cx + 6, bodyY - 2, cx + 8, bodyY + 4, WOOD[4]);
    b.line(cx + 8, bodyY + 4, cx + 6, bodyY + 10, WOOD[4]);
    b.line(cx + 6 - draw, bodyY - 1, cx + 6 - draw, bodyY + 9, STONE[6]);
    if (draw) b.rect(cx + 4, bodyY + 4, 7, 1, STONE[6]);
  } else if (role === "guard") {
    // Shield + spear
    const thrust = clip === "work" && f === 2 ? 4 : 0;
    b.rect(cx + 3, bodyY + 1, 5, 8, rgb("#26407f"));
    b.rect(cx + 5, bodyY + 2, 1, 6, GOLD[2]);
    b.rect(cx + 4, bodyY + 4, 3, 1, GOLD[2]);
    b.line(cx - 2 + thrust, bodyY + 3, cx + 10 + thrust, bodyY + 1, WOOD[4]);
    b.rect(cx + 10 + thrust, bodyY, 3, 2, STONE[6]);
  } else if (role === "lumberjack") {
    // Woodcutter's axe
    b.line(ax, ay + 1, ax + 5 + workSwing, ay - 5 + Math.abs(workSwing), WOOD[4]);
    b.rect(ax + 4 + workSwing, ay - 7 + Math.abs(workSwing), 4, 4, STONE[5]);
  } else if (role === "farmer") {
    // Hoe / scythe
    b.line(ax, ay + 2, ax + 6 + workSwing, ay - 2 + workSwing, WOOD[4]);
    b.rect(ax + 5 + workSwing, ay - 3 + workSwing, 4, 2, STONE[5]);
  } else {
    // Worker mallet / pick
    b.line(ax, ay + 1, ax + 5 + workSwing, ay - 4 + Math.abs(workSwing), WOOD[4]);
    b.rect(ax + 4 + workSwing, ay - 6 + Math.abs(workSwing), 4, 3, ROCK[3]);
  }

  b.outline(INK);
  return b;
}

export type VillagerAtlas = Record<VillagerRole, Record<VillagerClip, { right: Surface[]; left: Surface[] }>>;

export function paintVillagerAtlas(): VillagerAtlas {
  const roles: VillagerRole[] = ["worker", "lumberjack", "farmer", "archer", "guard"];
  const clips: VillagerClip[] = ["idle", "walk", "work", "carry"];
  const out = {} as VillagerAtlas;
  for (const role of roles) {
    out[role] = {} as Record<VillagerClip, { right: Surface[]; left: Surface[] }>;
    for (const clip of clips) {
      const right: Surface[] = [];
      const left: Surface[] = [];
      for (let f = 0; f < 4; f++) {
        const b = paintFrame(role, clip, f);
        right.push(b.toSurface());
        const flipped = new PixelBuffer(b.w, b.h);
        for (let y = 0; y < b.h; y++) {
          for (let x = 0; x < b.w; x++) {
            const c = b.data[y * b.w + x];
            if (c) flipped.set(b.w - 1 - x, y, c);
          }
        }
        left.push(flipped.toSurface());
      }
      out[role][clip] = { right, left };
    }
  }
  return out;
}
