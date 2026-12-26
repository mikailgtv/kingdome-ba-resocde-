import type { Ctx } from "../core/surface";

export interface Marker {
  x: number;
  age: number;
  kind: "walk" | "run" | "blocked";
}

export const MARKER_SECONDS = 1;

const CHEVRON = ["#.....#", "##...##", ".##.##.", "..###..", "...#..."];
const CROSS = ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"];

/** Brief destination cue: bouncing chevron(s) over a closing ring on the turf. */
export function drawMarker(ctx: Ctx, m: Marker, x: number, ground: number) {
  const u = m.age / MARKER_SECONDS;
  if (u >= 1) return;
  const fade = u > 0.6 ? (1 - u) / 0.4 : 1;
  const plot = (rows: string[], y: number, colour: string) => {
    for (const [dx, dy, c] of [[0, 1, "#1b1626"], [0, 0, colour]] as const) {
      ctx.fillStyle = c;
      rows.forEach((row, j) => {
        for (let i = 0; i < row.length; i++) if (row[i] === "#") ctx.fillRect(x - (row.length >> 1) + i + dx, y + j + dy, 1, 1);
      });
    }
  };
  ctx.globalAlpha = fade;
  if (m.kind === "blocked") plot(CROSS, ground - 12, "#e2806a");
  else {
    const y = ground - 13 + Math.round(Math.sin(u * 14) * 1.5);
    plot(CHEVRON, y, "#ffe9a0");
    if (m.kind === "run") plot(CHEVRON, y - 5, "#f2c84b");
    const r = Math.round(9 - u * 5);
    ctx.fillStyle = "#ffe9a0";
    ctx.fillRect(x - r, ground, 3, 1);
    ctx.fillRect(x + r - 2, ground, 3, 1);
    ctx.fillRect(x - r + 3, ground + 1, r * 2 - 5, 1);
  }
  ctx.globalAlpha = 1;
}
