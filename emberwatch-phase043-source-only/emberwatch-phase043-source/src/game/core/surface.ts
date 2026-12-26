/** Offscreen surface factory. Injectable so the renderer can run outside the DOM (tools, tests). */
export type Surface = HTMLCanvasElement;
export type Ctx = CanvasRenderingContext2D;

let factory: (w: number, h: number) => Surface = (w, h) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};

export function setSurfaceFactory(f: (w: number, h: number) => Surface) {
  factory = f;
}

export function createSurface(w: number, h: number): Surface {
  return factory(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
}

export function context(s: Surface): Ctx {
  const ctx = s.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  return ctx;
}
