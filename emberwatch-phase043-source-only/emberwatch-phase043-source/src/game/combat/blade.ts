import { GOLD, ROOF, WOOD } from "../assets/palette";
import { PixelBuffer, rgb } from "../core/pixel";
import type { Strike } from "./CombatConfig";

// Hand and elbow offsets from the feet, blade angle, shoulder lean, cape sweep and arc length.
type Swing = [number, number, number, number, number, number, number, number];
const SLASH: Swing[] = [
  [ 3, -14, -3, -14,  -30,  0,  3,  0],
  [ 5, -20, -2, -15,  -64,  0,  3,  0],
  [ 1, -26, -5, -22, -102, -1,  4,  0],
  [-5, -27, -9, -22, -126, -2,  5,  0],
  [ 4, -26, -1, -21,  -63,  1,  8, 46],
  [10, -20,  5, -20,   -9,  4, 11, 78],
  [ 9, -16,  4, -17,   18,  4, 11, 70],
  [ 8, -13,  3, -15,   29,  3,  8, 34],
  [ 6, -13,  1, -15,   16,  2,  6,  0],
  [ 3, -14, -2, -15,   -5,  1,  4,  0],
  [ 0, -13, -4, -16,   28,  0,  3,  0],
];
const ROYAL: Swing[] = [
  SLASH[0], SLASH[1],
  [ 6, -25, -2, -21,  -76,  0,  4,   0],
  [ 4, -28, -3, -24,  -88, -1,  5,   0],
  [ 4, -29, -3, -25,  -92, -1,  7,   0],
  [ 4, -29, -3, -25,  -92, -1,  9,   0],
  [ 6, -27,  0, -24,  -66,  1, 11,  38],
  [10, -21,  4, -22,  -16,  4, 14,  89],
  [11, -19,  5, -19,   -4,  5, 14, 100],
  [11, -18,  5, -19,    0,  5, 13,  50],
  [10, -18,  4, -19,    1,  4, 12,  20],
  [ 9, -17,  3, -18,    3,  3, 10,   0],
  [ 8, -15,  2, -17,    6,  2,  8,   0],
  SLASH[8], SLASH[9], SLASH[10],
];

export function swingFrame(kind: Strike, frame: number) {
  const [hx, hy, ex, ey, angle, lean, flow, arc] = (kind === "royal" ? ROYAL : SLASH)[frame];
  return { hx, hy, ex, ey, angle, lean, flow, arc, royal: kind === "royal", frame };
}
export type BladePose = ReturnType<typeof swingFrame>;

const silver = rgb("#b6d5eb");
const edge = rgb("#fffef8");
const ice = rgb("#6dddfc");
const blue = rgb("#3658ae");
const ink = rgb("#151c30");

const BLADE_BACK = [ROOF[3], rgb("#7095b8"), GOLD[1], rgb("#3ea9e0")];
const BLADE_CORE = [silver, rgb("#d8eeff"), GOLD[2], rgb("#a8f2ff")];
const BLADE_EDGE = [edge, edge, GOLD[3], rgb("#fff9cc")];

/** Rasterise into the pose at sheet creation, never rotate or scale an in-game sprite. */
export function paintBlade(b: PixelBuffer, cx: number, ground: number, swing: BladePose, swordTier = 0) {
  const { hx, hy, angle, arc, royal, frame } = swing;
  const x = cx + hx, y = ground + hy;
  const rad = Math.PI / 180;
  const dx = Math.cos(angle * rad), dy = Math.sin(angle * rad);
  const charged = royal && frame >= 2 && frame <= 11;
  const length = (charged ? 22 : 19) + (swordTier >= 2 ? 2 : 0);
  if (arc) {
    // Interrupted, tapered ribbons of reflected light left by the tip.
    for (let a = arc; a > 0; a--) {
      const u = 1 - a / arc;
      const phase = (angle - a) * rad;
      const px = Math.round(x - 8 * dx + Math.cos(phase) * (length + 8));
      const py = Math.round(y - 8 * dy + Math.sin(phase) * (length + 8));
      const width = Math.ceil(u * (royal ? 5 : 3));
      for (let i = 0; i <= width; i++) {
        if (a % 4 && (u < 0.2 || (i === width && u < 0.5))) continue;
        const tone = i === 0 ? edge : i === 1 ? (royal || swordTier >= 2 ? GOLD[2] : silver) : rgb(royal || swordTier >= 3 ? "#59eaff" : "#add5ef", 155);
        b.set(px - Math.round(i * Math.cos(phase)), py - Math.round(i * Math.sin(phase)), tone);
      }
    }
  }
  const sword = new PixelBuffer(b.w, b.h);
  const dot = (d: number, cross: number, c: number) => {
    sword.set(Math.round(x + dx * d - dy * cross), Math.round(y + dy * d + dx * cross), c);
  };
  const backC = BLADE_BACK[swordTier] ?? ROOF[3];
  const coreC = BLADE_CORE[swordTier] ?? silver;
  const edgeC = BLADE_EDGE[swordTier] ?? edge;
  for (let d = -4; d < length; d += 0.45) {
    const grip = d < 3;
    if (d > length - 2) dot(d, 0, edge);
    else {
      dot(d, 1, grip ? WOOD[2] : charged ? ice : backC);
      dot(d, 0, grip ? WOOD[3] : charged ? edge : coreC);
      dot(d, -1, grip ? WOOD[1] : charged ? GOLD[3] : edgeC);
    }
  }
  for (let i = -4; i <= 4; i++) {
    dot(2, i, GOLD[0]);
    dot(3, i, GOLD[2]);
    dot(4, i, Math.abs(i) === 4 ? GOLD[2] : Math.abs(i) < 2 ? blue : ink);
  }
  for (let i = -1; i <= 1; i++) dot(-4, i, GOLD[2]);
  dot(3, 0, GOLD[3]);
  sword.outline(ink);
  sword.data.forEach((colour, i) => { if (colour) b.data[i] = colour; });
  if (charged && frame <= 6) {
    const r = frame === 5 ? 5 : frame === 4 ? 3 : 2;
    for (let i = -r; i <= r; i++) {
      dot(length - 1, i, i % 2 ? GOLD[3] : edge);
      dot(length - 1 + i, 0, edge);
    }
  }
}