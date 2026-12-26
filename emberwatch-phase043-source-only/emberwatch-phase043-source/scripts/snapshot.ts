/** Dev tool: renders the knight sheet and all time-of-day stages to PNG. See README.md. */
import { mkdirSync, writeFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { context, createSurface, setSurfaceFactory, type Surface } from "../src/game/core/surface";
import { Knight } from "../src/game/character/Knight";
import { DynamicLighting } from "../src/game/lighting/DynamicLighting";
import { Renderer } from "../src/game/render/Renderer";
import { DayNightCycle } from "../src/game/time/DayNightCycle";
import { STAGES } from "../src/game/time/TimeConfig";
import { paintKnightSheet, FRAME, CLIP_ROWS } from "../src/game/character/CharacterSprites";
import { CastleProgression } from "../src/game/progression/CastleProgression";

const OUT = process.argv[2] ?? "snapshots";
mkdirSync(OUT, { recursive: true });
setSurfaceFactory((w, h) => createCanvas(w, h) as unknown as HTMLCanvasElement);

const sheet = paintKnightSheet();
const save = (name: string, src: Surface, scale: number, h = src.height, w = src.width) => {
  const out = createSurface(w * scale, h * scale);
  const ctx = context(out);
  ctx.fillStyle = "#7fa38a";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(src, 0, 0, w, h, 0, 0, w * scale, h * scale);
  writeFileSync(`${OUT}/${name}.png`, (out as unknown as { toBuffer(t: string): Buffer }).toBuffer("image/png"));
};
save("knight", sheet, 2, FRAME.h * CLIP_ROWS, FRAME.w * 10);

const renderer = new Renderer();
const knight = new Knight();
const light = new DynamicLighting();
const cycle = new DayNightCycle();
const kingdom = new CastleProgression();
const view = createSurface(640, 360);
function take(name: string) {
  renderer.render(view, { camX: 1600, t: 3.1, hour: cycle.hour, light, knight, kingdom, marker: null });
  save(name, view, 2);
}
light.update(cycle);
for (const level of [4, 3, 2, 1]) {
  kingdom.restore({ level, coins: 0, collected: [] });
  take(`castle-${level}`);
}
for (const stage of STAGES) {
  cycle.hour = stage.preview;
  for (let i = 0; i < 60; i++) light.update(cycle); // let the staggered regrade settle
  take(stage.id);
}
