/**
 * Paints the knight's sprite sheet frame by frame. Helmet, torso and shield are
 * hand-plotted bitmaps; limbs, cape and plume are posed per frame.
 */
import { clamp } from "../core/math";
import { PixelBuffer, rgb, type Color } from "../core/pixel";
import type { Surface } from "../core/surface";
import { CRIMSON } from "../assets/palette";
import { paintBlade, swingFrame, type BladePose } from "../combat/blade";


export const FRAME = { w: 72, h: 58, anchorX: 36 };

export type ClipName = "stand" | "idle" | "walk" | "run" | "turn" | "guard" | "attack" | "royal";
/** Rows of the sheet; the left-facing copy sits CLIP_ROWS further down. */
export const CLIPS: Record<ClipName, { row: number; frames: number }> = {
  stand: { row: 0, frames: 8 },
  idle: { row: 1, frames: 16 },
  walk: { row: 2, frames: 8 },
  run: { row: 3, frames: 8 },
  turn: { row: 4, frames: 3 },
  guard: { row: 5, frames: 8 },
  attack: { row: 6, frames: 11 },
  royal: { row: 7, frames: 16 },
};
export const CLIP_ROWS = 8;
const COLUMNS = 16;

const INK = rgb("#161a2c");
const INKS: Record<string, Color> = {
  k: INK,
  "1": rgb("#44506e"), "2": rgb("#7585a3"), "3": rgb("#b0bfd2"), "4": rgb("#eef4f8"),
  b: rgb("#17244f"), B: rgb("#26407f"), c: rgb("#4569b4"),
  g: rgb("#f2c84b"), G: rgb("#b8802c"), v: rgb("#0a0c16"),
  l: rgb("#8b5635"), L: rgb("#5a3526"), d: rgb("#33201c"),
};

const HELMET = {
  side: [
    "...kkkkkk...",
    "..k344332k..",
    ".k34433221k.",
    ".k34433222k.",
    ".kgggggggggk",
    ".k322kvvvvvv",
    ".k321k33322k",
    ".k322k32322k",
    ".k221k33321k",
    "..k21k3221k.",
    "..kk1kkkkk..",
    "...kkk......",
  ],
  quarter: [
    "...kkkkkk...",
    "..k344332k..",
    ".k34443321k.",
    ".k34443321k.",
    ".kggggggggk.",
    ".k3kvvvgvvk.",
    ".k3k333g32k.",
    ".k2k313g12k.",
    ".k2k333g32k.",
    "..k1k33g2k..",
    "...kkkkkk...",
    "....kkk.....",
  ],
  front: [
    "...kkkkkk...",
    "..k344332k..",
    ".k34433221k.",
    ".k34433221k.",
    ".kggggggggk.",
    ".kvvvggvvvk.",
    ".k333gg221k.",
    ".k313gg211k.",
    ".k333gg221k.",
    "..k33gg21k..",
    "...kkkkkk...",
    "....kkkk....",
  ],
};

const TORSO = {
  side: [
    "..kkkkkk..",
    ".k344332k.",
    "k34cBBb32k",
    "k3cBBBbb2k",
    "kkcBgBbb1k",
    ".kcgggbbk.",
    ".kcBgBbbk.",
    ".kcBBBbbk.",
    ".kLlglLLk.",
    ".k3cBBb2k.",
    "k3cBBBbb2k",
    "kkcBkkbbkk",
  ],
  front: [
    "..kkkkkkkk..",
    ".k33444332k.",
    "k34cBBBBb32k",
    "k43cBBBBb21k",
    "kk2cBggBb1kk",
    "..kcggggbk..",
    "..kcBggBbk..",
    "..kcBBBBbk..",
    "..kLlggLLk..",
    ".k3cBBBBb2k.",
    ".k3cBBBBb2k.",
    ".kkcBkkBbkk.",
  ],
};

const SHIELD = [
  "kkkkkkkkk",
  "k4433332k",
  "k3ccgBb2k",
  "k3cBgBb2k",
  "k3gggggGk",
  "k3cBgBb2k",
  "k3cBgBb1k",
  ".k3BgB1k.",
  "..k3g1k..",
  "...kkk...",
];

const BRACED = [
  "....kkkkk....",
  "..kk44433kk..",
  "kk44ggggg33kk",
  "k43cBBgBBb32k",
  "k3ccBBgBBbb2k",
  "k3cBgggggBb2k",
  "k3ccBBgBBbb2k",
  "k3cBBBgBBbb1k",
  "k3cBBBgBBbb1k",
  ".k3cBBgBbb1k.",
  ".k3BBBgbbb1k.",
  "..k3cbgbb1k..",
  "...k3Bgb1k...",
  "....k3g1k....",
  ".....kkk.....",
];

type View = "side" | "quarter" | "front";

interface Pose {
  view: View;
  head: View;
  /** Thigh angle and knee bend for near / far leg, radians. */
  legs: [number, number, number, number];
  arm: number;
  elbow: number;
  lean: number;
  lift: number;
  breath: number;
  /** Cape: how far it streams back, and its ripple phase / strength. */
  flow: number;
  ripple: number;
  phase: number;
  brace?: number;
  blade?: BladePose;
}

const STANCE: Pose = {
  view: "side", head: "side", legs: [-0.16, 0, 0.2, 0.05], arm: -0.08, elbow: 0.25,
  lean: 0, lift: 0, breath: 0, flow: 2.5, ripple: 1, phase: 0,
};

export interface KnightGear {
  sword: number;
  shield: number;
  armor: number;
}

function bitmap(b: PixelBuffer, rows: string[], x: number, y: number, shear = 0, palette: Record<string, Color> = INKS) {
  rows.forEach((row, j) => {
    const dx = Math.round(shear * (1 - j / rows.length));
    for (let i = 0; i < row.length; i++) if (row[i] !== ".") b.set(x + i + dx, y + j, palette[row[i]]);
  });
}

/** Rounded armour limb: ink silhouette, then three shaded columns. */
function limb(b: PixelBuffer, pts: [number, number][], tones: Color[]) {
  const pass = (fn: (x: number, y: number) => void) => {
    for (let s = 0; s < pts.length - 1; s++) {
      const [x0, y0] = pts[s];
      const [x1, y1] = pts[s + 1];
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      for (let i = 0; i <= n; i++) fn(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n));
    }
  };
  pass((x, y) => b.rect(x - 2, y - 1, 5, 3, INK));
  pass((x, y) => tones.forEach((c, i) => b.set(x - 1 + i, y, c)));
}

/** Cloth swept along a bending spine, so the hem stays broad however hard it streams. */
function paintCape(b: PixelBuffer, x: number, top: number, bottom: number, p: Pose) {
  const cloth = new PixelBuffer(b.w, b.h);
  const front = p.view === "front";
  const length = bottom - top - 1;
  const sweep = front ? 0 : p.flow * 0.088;
  let px = x;
  let py = top;
  const step = 0.4;
  for (let s = 0; s < length; s += step) {
    const k = s / length;
    const ripple = Math.sin(k * 5.5 - p.phase) * p.ripple * k * 0.22;
    const angle = sweep * (0.75 + k * 0.4) + ripple;
    px -= Math.sin(angle) * step;
    py += Math.cos(angle) * step;
    const width = front ? 11 + k * 6 : p.view === "quarter" ? 8 + k * 5 : 5 + k * 5.5;
    // across the cloth, perpendicular to the spine; eased near the neck so it hangs from the shoulders
    const tilt = angle * Math.min(1, k * 2);
    for (let w = -width / 2; w <= width / 2; w += step) {
      const u = w / width + 0.5;
      const fold = Math.sin(u * 8.5 + k * 2.4 - p.phase);
      let tone = fold > 0.45 ? 3 : fold > -0.35 ? 2 : 1;
      if (k > 0.93) tone = Math.max(0, tone - 1);
      const cy = Math.min(bottom - 1, py - Math.sin(tilt) * w);
      cloth.set(px + Math.cos(tilt) * w, cy, CRIMSON[tone]);
    }
  }
  cloth.outline(INK);
  cloth.data.forEach((c, i) => {
    if (c) b.data[i] = c;
  });
}

function gearPalettes(gear: KnightGear) {
  const armorMap = { ...INKS };
  if (gear.armor >= 1) {
    armorMap["3"] = rgb("#c5d4e6");
    armorMap["4"] = rgb("#f6fbff");
  }
  if (gear.armor >= 2) {
    armorMap.B = rgb("#2b4b9c");
    armorMap.c = rgb("#5d8ae0");
    armorMap.g = rgb("#ffe066");
  }
  if (gear.armor >= 3) {
    armorMap["2"] = rgb("#8ea0be");
    armorMap["3"] = rgb("#dce6f2");
    armorMap.B = rgb("#7e1d36");
    armorMap.c = rgb("#cc3c48");
    armorMap.g = rgb("#fff08a");
  }
  const shieldMap = { ...INKS };
  if (gear.shield >= 1) {
    shieldMap["3"] = rgb("#d5e2f0");
    shieldMap["4"] = rgb("#ffffff");
  }
  if (gear.shield >= 2) {
    shieldMap["3"] = rgb("#f2c84b");
    shieldMap["4"] = rgb("#fff5b0");
    shieldMap.B = rgb("#7d1c32");
    shieldMap.c = rgb("#c93842");
  }
  if (gear.shield >= 3) {
    shieldMap["3"] = rgb("#ffd95c");
    shieldMap["4"] = rgb("#fffbe0");
    shieldMap.B = rgb("#1f4d9e");
    shieldMap.c = rgb("#5ce0ff");
    shieldMap.g = rgb("#fff6aa");
  }
  const plumeTop = gear.armor >= 3 ? rgb("#ffd95c") : gear.armor >= 2 ? rgb("#e24a42") : INKS.c;
  const plumeBot = gear.armor >= 3 ? rgb("#d08b28") : gear.armor >= 2 ? rgb("#941e2e") : INKS.B;
  return { armorMap, shieldMap, plumeTop, plumeBot };
}

function paintPose(p: Pose, gear: KnightGear): PixelBuffer {
  const b = new PixelBuffer(FRAME.w, FRAME.h);
  const { armorMap, shieldMap, plumeTop, plumeBot } = gearPalettes(gear);
  const ground = FRAME.h - 1;
  const cx = FRAME.anchorX;
  const thigh = 6;
  const shin = 6;

  const solve = (angle: number, bend: number, offset: number) => {
    const kx = Math.sin(angle) * thigh;
    const ky = Math.cos(angle) * thigh;
    const a = angle - bend;
    return { offset, kx, ky, fx: kx + Math.sin(a) * shin, fy: ky + Math.cos(a) * shin, tilt: a };
  };
  const spread = p.view === "side" ? 1 : p.view === "quarter" ? 2 : 3;
  const near = solve(p.legs[0], p.legs[1], -spread);
  const far = solve(p.legs[2], p.legs[3], spread);
  // plant the lower foot: the body's bob comes from real leg geometry
  const hip = Math.round(ground - 1 - Math.max(near.fy, far.fy) - p.lift);
  const torso = p.view === "front" ? TORSO.front : TORSO.side;
  const torsoX = cx - torso[0].length / 2;
  const torsoY = hip - 9 + p.breath;
  const headY = torsoY - 10;

  paintCape(b, cx - (p.view === "side" ? 2 : 0) + Math.round(p.lean), torsoY + 1, ground - 1, p);

  const leg = (l: typeof near, isFar: boolean) => {
    const x = cx + l.offset;
    const tones = isFar ? [INKS["1"], INKS["1"], INKS.b] : [INKS["3"], INKS["2"], INKS["1"]];
    const fx = Math.round(x + l.fx);
    const fy = Math.round(hip + l.fy);
    limb(b, [[x, hip], [x + l.kx, hip + l.ky], [fx, fy - 1]], tones);
    // knee cop
    b.rect(x + l.kx - 1, hip + l.ky - 1, 3, 2, isFar ? INKS["2"] : INKS["4"]);
    // leather boot
    const toe = p.view === "front" ? 1 : 2;
    const pitch = l.tilt < -0.75 ? 1 : 0;
    b.rect(fx - 2, fy - 3, 5, 5, INK);
    b.rect(fx + 1, fy - 1 + pitch, toe + 2, 3, INK);
    b.rect(fx - 1, fy - 2, 3, 3, isFar ? INKS.L : INKS.l);
    b.rect(fx - 1, fy, toe + 3, 1, isFar ? INKS.d : INKS.L);
    b.set(fx - 1, fy - 2, isFar ? INKS.l : INKS.g);
  };

  leg(far, true);
  if (p.view === "side" && !p.brace) {
    bitmap(b, SHIELD, cx + 2 + Math.round(p.lean), torsoY + 3 + Math.round(Math.sin(p.arm) * 1.5), 0, shieldMap);
  }
  leg(near, false);
  bitmap(b, torso, torsoX, torsoY, p.lean, armorMap);

  // plume, streaming with the cape
  const hx = cx - 6 + Math.round(p.lean);
  const swish = Math.sin(p.phase) * 0.8;
  for (let i = 0; i < 9; i++) {
    const px = hx + (p.head === "front" ? 6 : 7 - i);
    const py = headY - 2 + Math.round((i * i) / (14 + p.flow) + (i > 4 ? swish : 0));
    if (p.head === "front" && i > 4) break;
    const y = p.head === "front" ? headY - 3 + i : py;
    b.rect(px - 1, y - 1, 3, 4, INK);
  }
  for (let i = 0; i < 9; i++) {
    if (p.head === "front") {
      if (i < 4) b.rect(hx + 6, headY - 3 + i, 1, 1, i < 2 ? plumeTop : plumeBot);
      continue;
    }
    const py = headY - 2 + Math.round((i * i) / (14 + p.flow) + (i > 4 ? swish : 0));
    b.set(hx + 7 - i, py, plumeTop);
    b.set(hx + 7 - i, py + 1, plumeBot);
  }
  bitmap(b, HELMET[p.head], hx, headY, 0, armorMap);

  const arm = (sx: number, angle: number, elbow: number) => {
    const ex = p.blade ? cx + p.blade.ex : sx + Math.sin(angle) * 5;
    const ey = p.blade ? ground + p.blade.ey : torsoY + 3 + Math.cos(angle) * 5;
    const a = angle + elbow;
    const wx = p.blade ? cx + p.blade.hx : Math.round(ex + Math.sin(a) * 4);
    const wy = p.blade ? ground + p.blade.hy : Math.round(ey + Math.cos(a) * 4);
    limb(b, [[sx, torsoY + 3], [ex, ey], [wx, wy]], [armorMap["3"], armorMap["2"], armorMap["1"]]);
    // pauldron and leather glove
    b.rect(sx - 2, torsoY + 1, 5, 4, INK);
    b.rect(sx - 2, torsoY + 1, 4, 1, gear.armor >= 2 ? armorMap.g : armorMap["4"]);
    b.rect(sx - 2, torsoY + 2, 4, 2, armorMap["3"]);
    b.set(sx + 1, torsoY + 3, armorMap["2"]);
    if (p.blade) paintBlade(b, cx, ground, p.blade, gear.sword);
    b.rect(wx - 2, wy - 1, 5, 4, INK);
    b.rect(wx - 1, wy, 3, 2, INKS.l);
    b.rect(wx - 1, wy + 1, 3, 1, INKS.L);
  };
  if (p.view === "side") arm(cx - 3 + Math.round(p.lean * 0.7), p.arm, p.elbow);
  else {
    arm(cx - 6, -0.1, 0.15);
    bitmap(b, SHIELD, cx + (p.view === "front" ? 2 : 3), torsoY + 3, 0, shieldMap);
  }
  if (p.brace) {
    const shield = p.brace >= 0.6 ? BRACED : SHIELD;
    const dx = Math.round(p.brace * 4);
    const dy = Math.round(p.brace * 8);
    bitmap(b, shield, cx + 2 + dx, torsoY + 3 - dy, 0, shieldMap);
  }
  return b;
}

const TAU = Math.PI * 2;

/** One leg through a stride: planted while sweeping back, bent while swinging forward. */
function stride(phase: number, reach: number, bend: number, bias = 0): [number, number] {
  return [Math.cos(phase) * reach + bias, 0.08 + Math.max(0, -Math.sin(phase)) * bend];
}

function poseFor(clip: ClipName, f: number): Pose {
  const n = CLIPS[clip].frames;
  const u = f / n;
  if (clip === "guard") {
    const brace = [0.13, 0.44, 0.76, 1, 1, 0.98, 0.94, 0.98][f];
    return {
      ...STANCE, brace, lean: brace * 1.6, breath: f === 6 ? 1 : 0,
      arm: 0.15 + brace, elbow: 1.15 * brace, flow: 4, phase: (f - 3) * TAU / 5,
      legs: [-0.25 - 0.25 * brace, 0.16, 0.23 + 0.52 * brace, 0.38 * brace],
    };
  }
  if (clip === "attack" || clip === "royal") {
    const blade = swingFrame(clip, f);
    const step = Math.max(0, blade.lean / 5);
    return {
      ...STANCE, blade, lean: blade.lean, flow: blade.flow, phase: u * TAU,
      legs: [-0.16 - step * 0.4, 0.08, 0.24 + 0.52 * step, 0.26 * step],
    };
  }
  if (clip === "walk" || clip === "run") {
    const run = clip === "run";
    const a = u * TAU;
    const [n1, n2] = stride(a, run ? 0.78 : 0.44, run ? 1.75 : 0.95, run ? 0.12 : 0);
    const [f1, f2] = stride(a + Math.PI, run ? 0.78 : 0.44, run ? 1.75 : 0.95, run ? 0.12 : 0);
    return {
      ...STANCE,
      legs: [n1, n2, f1, f2],
      arm: -Math.cos(a) * (run ? 0.95 : 0.5),
      elbow: run ? 1.25 : 0.35,
      lean: run ? 2.6 : 0.7,
      lift: run ? Math.max(0, Math.cos(a * 2 + 0.5)) * 2 : 0,
      flow: run ? 12 : 5.5,
      ripple: run ? 2 : 1.4,
      phase: a,
    };
  }
  if (clip === "turn") {
    // right → quarter → front → quarter (mirrored by the painter)
    return { ...STANCE, view: f === 1 ? "front" : "quarter", head: f === 1 ? "front" : "quarter", legs: [-0.05, 0.05, 0.05, 0.05], flow: 1.5, phase: f };
  }
  const base = { ...STANCE, breath: u > 0.35 && u < 0.8 ? 1 : 0, phase: u * TAU };
  if (clip === "idle") {
    // a calm look toward the viewer, then back to watch
    const head: View = f < 3 || f > 13 ? "side" : f < 5 || f > 11 ? "quarter" : "front";
    return { ...base, head, breath: f % 8 > 2 && f % 8 < 7 ? 1 : 0, phase: (f / 8) * TAU, arm: -0.08 + (f > 4 && f < 12 ? 0.12 : 0) };
  }
  return base;
}

export function paintKnightSheet(gear: KnightGear = { sword: 0, shield: 0, armor: 0 }): Surface {
  const sheet = new PixelBuffer(FRAME.w * COLUMNS, FRAME.h * CLIP_ROWS * 2);
  for (const name of Object.keys(CLIPS) as ClipName[]) {
    const { row, frames } = CLIPS[name];
    for (let f = 0; f < frames; f++) {
      const b = paintPose(poseFor(name, f), gear);
      for (let y = 0; y < FRAME.h; y++)
        for (let x = 0; x < FRAME.w; x++) {
          const c = b.data[y * FRAME.w + x];
          if (!c) continue;
          const mx = clamp(FRAME.anchorX * 2 - x, 0, FRAME.w - 1);
          const flipRight = name === "turn" && f === 2;
          sheet.set(f * FRAME.w + (flipRight ? mx : x), row * FRAME.h + y, c);
          sheet.set(f * FRAME.w + (flipRight ? x : mx), (row + CLIP_ROWS) * FRAME.h + y, c);
        }
    }
  }
  return sheet.toSurface();
}
