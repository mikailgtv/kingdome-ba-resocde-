import { memo, useLayoutEffect, useRef, type ButtonHTMLAttributes } from "react";
import { bayer, clamp } from "../game/core/math";
import { print, textWidth } from "../game/core/letters";
import { TIME } from "../game/time/TimeConfig";
import { COLOURS, ICONS, type IconName } from "./art";

const CREAM = "#fff0ce";
export const GOLD = "#ffcf67";

export const Icon = memo(function Icon({ name, scale = 2, colour = CREAM }: {
  name: IconName; scale?: number; colour?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const rows = ICONS[name];
  const w = Math.max(...rows.map(row => row.length));
  const h = rows.length;
  useLayoutEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    ctx.clearRect(0, 0, w, h + 1);
    for (const shade of [1, 0]) {
      rows.forEach((row, y) => {
        for (let i = 0; i < row.length; i++) {
          if (row[i] === ".") continue;
          ctx.fillStyle = shade ? "#110f19" : COLOURS[row[i]] ?? colour;
          ctx.fillRect(i, y + shade, 1, 1);
        }
      });
    }
  }, [rows, w, h, colour]);
  return <canvas ref={ref} width={w} height={h + 1} aria-hidden className="pixelated icon" style={{ width: w * scale, height: (h + 1) * scale }} />;
});

/** The accessible text and the art use exactly the same value. */
export const Type = memo(function Type({ children, scale = 2, colour = CREAM }: {
  children: string; scale?: number; colour?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = textWidth(children);
  useLayoutEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    ctx.clearRect(0, 0, w, 9);
    print(ctx, children, 0, 1, "#110f19");
    print(ctx, children, 0, 0, colour);
  }, [w, colour, children]);
  return <span className="pixel-text">
    <span className="sr-only">{children}</span>
    <canvas ref={ref} width={w} height={9} aria-hidden className="pixelated" style={{ width: w * scale, height: 9 * scale }} />
  </span>;
});

export function PixelButton({ label, icon, pressed, className = "", children, ...props }:
  { label: string; icon?: IconName; pressed?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`pixel-button ${className}`} title={label} aria-label={label} aria-pressed={pressed} {...props}>
    {icon && <Icon name={icon} colour={pressed ? GOLD : CREAM} />}
    {children}
  </button>;
}

export function clockText(hour: number) {
  const minutes = Math.round(hour * 60);
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

const W = 38;
const H = 19;

/** Miniature sky: the sun and moon cross behind a tiny castle in step with the real ones. */
function Sky({ hour }: { hour: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    const day = clamp(Math.min(hour - 5, 20 - hour) / 1.8, 0, 1);
    const warm = clamp(1 - Math.abs(hour - 6.6) / 1.6, 0, 1) + clamp(1 - Math.abs(hour - 18.2) / 1.6, 0, 1);
    const blend = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
    const sky = Array.from({ length: 6 }, (_, band) => {
      const t = band / 5;
      const base = blend(blend([12, 22, 58], [42, 72, 122], t), blend([74, 134, 198], [186, 218, 228], t), day);
      const c = blend(base, blend([112, 78, 142], [255, 164, 88], t), warm * 0.85);
      return `rgb(${c.map(Math.round).join()})`;
    });
    for (let y = 0; y < H; y++) {
      const v = y * 5 / H;
      ctx.fillStyle = sky[Math.floor(v)];
      ctx.fillRect(0, y, W, 1);
      ctx.fillStyle = sky[Math.ceil(v)];
      for (let x = 0; x < W; x++) if (v % 1 + bayer(x, y) >= 1) ctx.fillRect(x, y, 1, 1);
    }
    if (day < 0.5) {
      ctx.fillStyle = "#e8f0ff";
      for (const [x, y] of [[4, 4], [11, 2], [19, 6], [27, 3], [34, 7], [31, 11], [7, 10]]) ctx.fillRect(x, y, 1, 1);
    }
    const body = (p: number, colour: string, moon: boolean) => {
      if (p < 0 || p > 1) return;
      const x = Math.round(3 + p * (W - 7));
      const y = Math.round(H - 5 - Math.sin(Math.PI * clamp(p, 0, 1)) * (H - 9));
      ctx.fillStyle = colour;
      ctx.fillRect(x - 1, y - 2, 3, 5);
      ctx.fillRect(x - 2, y - 1, 5, 3);
      if (moon) {
        ctx.fillStyle = "#24386c";
        ctx.fillRect(x + 1, y - 2, 2, 3);
      }
    };
    body((((hour - TIME.moonrise + 24) % 24) / ((TIME.moonset - TIME.moonrise + 24) % 24)), "#eef4ff", true);
    body((hour - TIME.sunrise) / (TIME.sunset - TIME.sunrise), "#fff0a8", false);
    for (let x = 0; x < W; x++) {
      const ridge = Math.round(Math.max(7 - Math.abs(x - 5), 4 - Math.abs(x - 15), 6 - Math.abs(x - 29)));
      ctx.fillStyle = day < 0.5 ? "#232853" : "#6387a6";
      ctx.fillRect(x, H - 3 - ridge, 1, Math.max(0, ridge));
      ctx.fillStyle = day < 0.5 ? "#202146" : "#345d56";
      ctx.fillRect(x, H - 3 - x * 53 % 3, 1, 4);
    }
    ctx.fillStyle = "#1b1626";
    ctx.fillRect(0, H - 2, W, 2);
    [[14, 6], [18, 9], [22, 6]].forEach(([x, h]) => ctx.fillRect(x, H - h, 3, h));
    ctx.fillRect(14, H - 4, 11, 3);
    ctx.fillStyle = "#ffc450";
    ctx.fillRect(19, H - 6, 1, 1);
  }, [hour]);
  return <canvas ref={ref} width={W} height={H} className="pixelated sky-dial" style={{ width: W * 2, height: H * 2 }} aria-hidden />;
}

export const SkyDial = memo(Sky);
