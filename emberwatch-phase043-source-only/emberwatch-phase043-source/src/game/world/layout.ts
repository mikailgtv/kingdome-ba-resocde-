/** Placement data only — where things stand. Painting lives in assets/, drawing in render/. */
import { WORLD } from "../config";
import { makeRng } from "../core/math";

export interface Prop {
  x: number;
  variant: number;
  flip: boolean;
  phase: number;
  dy: number;
}

export function buildLayout() {
  const rng = makeRng(WORLD.seed + 5);
  const scatter = (from: number, to: number, gap: [number, number], variants: number, keep?: (x: number) => boolean) => {
    const out: Prop[] = [];
    for (let x = from; x < to; x += rng.range(gap[0], gap[1])) {
      const prop = { x, variant: rng.int(0, variants - 1), flip: rng.chance(0.5), phase: rng.next() * 6.28, dy: rng.int(0, 2) };
      if (!keep || keep(x)) out.push(prop);
    }
    return out;
  };
  const away = (margin: number) => (x: number) => Math.abs(x - WORLD.castleX) > margin;

  return {
    // framing groves: the clearing around the castle stays open for construction
    trees: scatter(-300, WORLD.width + 300, [26, 92], 6, away(WORLD.castleClearance + 40)),
    bushes: scatter(-300, WORLD.width + 300, [20, 80], 3, away(120)),
    grass: scatter(0, WORLD.width, [5, 24], 4),
    tall: scatter(0, WORLD.width, [40, 150], 3, away(155)),
    flowers: scatter(0, WORLD.width, [18, 90], 4, away(18)),
    ferns: scatter(0, WORLD.width, [90, 260], 2, away(170)),
    rocks: scatter(0, WORLD.width, [60, 190], 3, away(160)),
    reeds: scatter(-200, WORLD.width + 500, [30, 130], 3),
    waterRocks: scatter(-200, WORLD.width + 500, [150, 340], 2),
    // Placed clear of every infernal rift so no fissure hides behind a foreground canopy.
    foregroundTrees: [-840, -350, 345, 700, 1020, 1300].map((dx, i) => ({
      x: WORLD.castleX + dx,
      variant: i % 2,
      flip: i % 3 === 0,
      phase: i * 1.7,
      dy: 0,
    })),
  };
}
export type Layout = ReturnType<typeof buildLayout>;
