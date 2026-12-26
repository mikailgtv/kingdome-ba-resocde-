/**
 * Stateless ambient particles: every position is a function of time,
 * so nothing accumulates and there is nothing to save or garbage-collect.
 */
import { hash2, mod } from "../core/math";
import type { Ctx } from "../core/surface";
import { wind } from "./wind";

/** Pollen and seed motes glinting in the sun. */
export function drawMotes(ctx: Ctx, w: number, groundY: number, cam: number, t: number, strength: number) {
  if (strength < 0.02) return;
  const count = Math.round((w * groundY) / 2200);
  for (let i = 0; i < count; i++) {
    const depth = 0.6 + hash2(i, 1) * 0.6;
    const x = mod(hash2(i, 2) * (w + 40) + t * (4 + hash2(i, 3) * 7) - cam * depth + Math.sin(t * 0.7 + i) * 8, w + 40) - 20;
    const y = groundY - hash2(i, 4) * 120 + Math.sin(t * (0.4 + hash2(i, 5)) + i * 2) * 9;
    const glint = Math.sin(t * 1.8 + i * 4.1);
    ctx.globalAlpha = (0.25 + Math.max(0, glint) * 0.65) * strength;
    ctx.fillStyle = "#fff4bd";
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    if (glint > 0.93) {
      ctx.globalAlpha = 0.3 * strength;
      ctx.fillRect(Math.round(x) - 1, Math.round(y), 3, 1);
      ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 3);
    }
  }
  ctx.globalAlpha = 1;
}

export function drawLeaves(ctx: Ctx, w: number, groundY: number, cam: number, t: number, colours: string[]) {
  const count = Math.round(w / 34);
  for (let i = 0; i < count; i++) {
    const period = 11 + hash2(i, 7) * 9;
    const u = mod(t / period + hash2(i, 8), 1);
    const x = mod(hash2(i, 9) * (w + 100) + u * 90 - cam + Math.sin(u * 22 + i) * 7, w + 100) - 50;
    const y = groundY - 110 + hash2(i, 10) * 40 + u * (110 - hash2(i, 10) * 40);
    const flip = Math.sin(t * 5 + i) > 0;
    ctx.fillStyle = colours[i % colours.length];
    ctx.fillRect(Math.round(x), Math.round(y), flip ? 2 : 1, flip ? 1 : 2);
  }
}

export function drawButterflies(ctx: Ctx, w: number, groundY: number, cam: number, t: number, strength: number) {
  // they settle in the grass one by one as light fades
  const awake = Math.round(strength * 9);
  for (let i = 0; i < awake; i++) {
    const home = 1180 + i * 105 + hash2(i, 12) * 60;
    const x = Math.round(home - cam + w / 2 + Math.sin(t * 0.5 + i) * 26 + Math.sin(t * 1.7 + i * 3) * 6);
    if (x < -5 || x > w + 5) continue;
    const y = Math.round(groundY - 14 - Math.abs(Math.sin(t * 0.9 + i * 2)) * 16 + Math.sin(t * 4 + i) * 2);
    const open = Math.sin(t * 16 + i) > 0;
    ctx.fillStyle = i % 2 ? "#fff3c4" : "#f09a4a";
    ctx.fillRect(x - (open ? 2 : 1), y - (open ? 0 : 1), open ? 2 : 1, 2);
    ctx.fillRect(x + 1, y - (open ? 0 : 1), open ? 2 : 1, 2);
    ctx.fillStyle = "#3a2627";
    ctx.fillRect(x, y, 1, 2);
  }
}

export function drawSmoke(ctx: Ctx, x: number, y: number, t: number, young: string, old: string) {
  for (let i = 0; i < 14; i++) {
    const u = mod(t * 0.13 + i / 14, 1);
    const px = x + u * u * 38 + Math.sin(u * 9 + i) * 2 + wind(x, t) * u * 5;
    const py = y - u * 42;
    const r = Math.round(1 + u * 3.5);
    ctx.globalAlpha = (1 - u) * 0.55;
    ctx.fillStyle = u < 0.4 ? young : old;
    ctx.fillRect(Math.round(px) - r, Math.round(py) - r + 1, r * 2 + 1, r * 2 - 1);
    ctx.fillRect(Math.round(px) - r + 1, Math.round(py) - r, r * 2 - 1, r * 2 + 1);
  }
  ctx.globalAlpha = 1;
}

/** Slowly wheeling star field with independent twinkle. */
export function drawStars(ctx: Ctx, w: number, horizon: number, hour: number, t: number, strength: number) {
  if (strength < 0.02) return;
  const count = Math.round((w * horizon) / 620);
  for (let i = 0; i < count; i++) {
    const x = Math.round(mod(hash2(i, 51) * (w + 20) + mod(hour + 12, 24) * 7, w + 20) - 10);
    const v = hash2(i, 52);
    const y = Math.round(v * v * horizon);
    const size = hash2(i, 53);
    const twinkle = 0.62 + 0.38 * Math.sin(t * (0.7 + hash2(i, 54) * 2.4) + i * 5);
    ctx.globalAlpha = strength * twinkle * (1 - (y / horizon) * 0.7) * (0.45 + size * 0.55);
    ctx.fillStyle = i % 9 === 0 ? "#ffdcb4" : i % 5 === 0 ? "#a8c8ff" : "#f4f8ff";
    ctx.fillRect(x, y, 1, 1);
    if (size > 0.95) {
      ctx.globalAlpha *= 0.5;
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
    }
  }
  ctx.globalAlpha = 1;
}
