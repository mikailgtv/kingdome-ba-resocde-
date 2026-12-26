import { context, createSurface, type Surface } from "./surface";

/** Packed little-endian ABGR colour. */
export type Color = number;

export function rgb(hex: string, a = 255): Color {
  const n = parseInt(hex.slice(1), 16);
  return ((a << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
}

export function mix(a: Color, b: Color, t: number): Color {
  const r = (a & 255) + ((b & 255) - (a & 255)) * t;
  const g = ((a >>> 8) & 255) + (((b >>> 8) & 255) - ((a >>> 8) & 255)) * t;
  const bl = ((a >>> 16) & 255) + (((b >>> 16) & 255) - ((a >>> 16) & 255)) * t;
  return (((a >>> 24) << 24) | (Math.round(bl) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
}

/** Tiny software rasteriser for authoring pixel art with hard edges. */
export class PixelBuffer {
  readonly data: Uint32Array;
  constructor(
    readonly w: number,
    readonly h: number,
    /** When true, x coordinates wrap around — used for seamless strips. */
    readonly wrap = false,
  ) {
    this.data = new Uint32Array(w * h);
  }

  private index(x: number, y: number) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (this.wrap) x = ((x % this.w) + this.w) % this.w;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return -1;
    return y * this.w + x;
  }

  set(x: number, y: number, c: Color) {
    const i = this.index(x, y);
    if (i >= 0) this.data[i] = c;
  }

  get(x: number, y: number): Color {
    const i = this.index(x, y);
    return i >= 0 ? this.data[i] : 0;
  }

  rect(x: number, y: number, w: number, h: number, c: Color) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }

  disc(cx: number, cy: number, r: number, c: Color) {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) this.set(cx + x, cy + y, c);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: Color, thick = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n);
      const y = Math.round(y0 + ((y1 - y0) * i) / n);
      this.rect(x, y, thick, thick, c);
    }
  }

  /** Adds a 1px outline around opaque pixels. */
  outline(c: Color) {
    const src = this.data.slice();
    const { w, h } = this;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (src[i]) continue;
        if ((x > 0 && src[i - 1]) || (x < w - 1 && src[i + 1]) || (y > 0 && src[i - w]) || (y < h - 1 && src[i + w]))
          this.data[i] = c;
      }
  }

  toSurface(): Surface {
    const s = createSurface(this.w, this.h);
    const ctx = context(s);
    const img = ctx.createImageData(this.w, this.h);
    new Uint32Array(img.data.buffer).set(this.data);
    ctx.putImageData(img, 0, 0);
    return s;
  }
}
