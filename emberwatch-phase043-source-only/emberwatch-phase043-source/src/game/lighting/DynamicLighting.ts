import { clamp } from "../core/math";
import type { Color } from "../core/pixel";
import { context, createSurface, type Surface } from "../core/surface";
import type { DayNightCycle } from "../time/DayNightCycle";
import { KEY_LIGHTS, LAYERS, type KeyLight, type Layer } from "./palettes";

const GRADE_SIZE = 7;
const SKY = 0;
const GRADES = 18;
const COLOURS = GRADES + LAYERS.length * GRADE_SIZE;
const SCALARS = COLOURS + 12;
const SIZE = SCALARS + 6;
const layerOffset = Object.fromEntries(LAYERS.map((l, i) => [l, GRADES + i * GRADE_SIZE])) as Record<Layer, number>;

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Flattens a key light so blending is one allocation-free loop. */
function flatten(k: KeyLight) {
  const out = [
    ...k.sky.flatMap(channels),
    ...LAYERS.flatMap((l) => [...channels(k.grades[l][0]), ...channels(k.grades[l][1]), k.grades[l][2] * 255]),
    ...[k.mist, k.waterTint, k.glint, k.sun].flatMap(channels),
    k.mistAlpha, k.fog, k.stars, k.night, k.daylight, k.ember,
  ];
  return Float32Array.from(out);
}
const KEYS = KEY_LIGHTS.map((k) => ({ hour: k.hour, values: flatten(k) }));

interface Graded {
  src: Surface;
  out: Surface;
  offset: number;
  applied: Float32Array;
  lastSeen: number;
}

/**
 * Turns the hour into light. Static art is re-tinted into cached copies only when its
 * layer's palette has visibly moved, with the work spread over several frames.
 */
export class DynamicLighting {
  readonly values = new Float32Array(SIZE);
  /** Position of sun and moon along their arcs, 0–1 while above the horizon. */
  sunProgress = 0;
  moonProgress = 0;
  /** Increments whenever the sky palette changes enough to repaint. */
  skyVersion = 0;
  private skyApplied = new Float32Array(18).fill(-99);
  private cache = new Map<Surface, Graded>();
  private queue: Graded[] = [];
  private cursor = 0;
  private frame = 0;

  get mistAlpha() { return this.values[SCALARS]; }
  get fog() { return this.values[SCALARS + 1]; }
  get stars() { return this.values[SCALARS + 2]; }
  get night() { return this.values[SCALARS + 3]; }
  get daylight() { return this.values[SCALARS + 4]; }
  get ember() { return this.values[SCALARS + 5]; }
  get mistColour() { return this.css(COLOURS); }
  get waterColour() { return this.css(COLOURS + 3); }
  get glintColour() { return this.css(COLOURS + 6); }
  get sunColour() { return this.css(COLOURS + 9); }

  update(cycle: DayNightCycle) {
    this.frame++;
    const hour = cycle.hour;
    this.sunProgress = cycle.sunProgress;
    this.moonProgress = cycle.moonProgress;
    let i = KEYS.length - 1;
    for (let k = 0; k < KEYS.length; k++) if (hour >= KEYS[k].hour) i = k;
    if (hour < KEYS[0].hour) i = KEYS.length - 1;
    const a = KEYS[i];
    const b = KEYS[(i + 1) % KEYS.length];
    const span = (b.hour - a.hour + 24) % 24;
    const raw = clamp(((hour - a.hour + 24) % 24) / span, 0, 1);
    const t = raw * raw * (3 - 2 * raw);
    for (let n = 0; n < SIZE; n++) this.values[n] = a.values[n] + (b.values[n] - a.values[n]) * t;

    for (let n = 0; n < 18; n++)
      if (Math.abs(this.values[SKY + n] - this.skyApplied[n]) > 0.9) {
        this.skyApplied.set(this.values.subarray(SKY, SKY + 18));
        this.skyVersion++;
        break;
      }
    this.refresh(cycle.gliding ? 560_000 : 260_000);
  }

  skyStops(): Color[] {
    return Array.from({ length: 6 }, (_, i) => {
      const o = SKY + i * 3;
      const v = this.values;
      return ((255 << 24) | (Math.round(v[o + 2]) << 16) | (Math.round(v[o + 1]) << 8) | Math.round(v[o])) >>> 0;
    });
  }

  /** The surface as lit right now. Returns the untouched original in neutral daylight. */
  lit(src: Surface, layer: Layer, changed = false): Surface {
    let g = this.cache.get(src);
    if (!g) {
      g = { src, out: src, offset: layerOffset[layer], applied: new Float32Array(GRADE_SIZE), lastSeen: -2 };
      g.applied.set([255, 255, 255, 255, 255, 255, 0]);
      this.cache.set(src, g);
      this.queue.push(g);
    }
    // Previously hidden assets skip background refresh. Re-light them on first use.
    if (changed || (g.lastSeen < this.frame - 1 && this.stale(g))) this.regrade(g);
    g.lastSeen = this.frame;
    return g.out;
  }

  /** Same grade for a single flat colour (flags, leaves, smoke). */
  litColour(c: Color, layer: Layer) {
    const o = layerOffset[layer];
    const v = this.values;
    const a = v[o + 6] / 255;
    const f = (ch: number, i: number) => Math.round(((ch * v[o + i]) / 255) * (1 - a) + v[o + 3 + i] * a);
    return `rgb(${f(c & 255, 0)},${f((c >>> 8) & 255, 1)},${f((c >>> 16) & 255, 2)})`;
  }

  private css(o: number) {
    const v = this.values;
    return `rgb(${Math.round(v[o])},${Math.round(v[o + 1])},${Math.round(v[o + 2])})`;
  }

  private stale(g: Graded) {
    for (let i = 0; i < GRADE_SIZE; i++) if (Math.abs(this.values[g.offset + i] - g.applied[i]) > 1.2) return true;
    // settle exactly on the original art once daylight is neutral again
    return g.out !== g.src && this.neutral(g.offset);
  }

  private neutral(o: number) {
    const v = this.values;
    return v[o] > 254.5 && v[o + 1] > 254.5 && v[o + 2] > 254.5 && v[o + 6] < 0.5;
  }

  private refresh(pixelBudget: number) {
    for (let n = 0; n < this.queue.length && pixelBudget > 0; n++) {
      this.cursor = (this.cursor + 1) % this.queue.length;
      const g = this.queue[this.cursor];
      if (g.lastSeen < this.frame - 1 || !this.stale(g)) continue;
      this.regrade(g);
      pixelBudget -= g.src.width * g.src.height;
    }
  }

  private regrade(g: Graded) {
    const { src, offset } = g;
    g.applied.set(this.values.subarray(offset, offset + GRADE_SIZE));
    if (this.neutral(offset)) {
      g.out = src;
      return;
    }
    if (g.out === src) g.out = createSurface(src.width, src.height);
    const ctx = context(g.out);
    const { width: w, height: h } = src;
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = this.css(offset);
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = this.values[offset + 6] / 255;
    ctx.fillStyle = this.css(offset + 3);
    ctx.fillRect(0, 0, w, h);
    // restore the sprite's exact hard-edged silhouette
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = "source-over";
  }
}
