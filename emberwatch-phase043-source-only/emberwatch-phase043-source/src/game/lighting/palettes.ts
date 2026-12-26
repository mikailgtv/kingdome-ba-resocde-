/**
 * Hand-tuned light for each key hour. Every scene layer has its own grade:
 *   [multiply colour, ambient colour, ambient strength]
 * so night is a repaint in moonlit hues, never a dark overlay.
 */
import { SKY_STOPS } from "../assets/palette";

export const LAYERS = [
  "clouds", "mountainFar", "mountainMid", "mountainNear", "forestFar", "forestMid", "forestNear",
  "trees", "castle", "terrain", "foreground", "knight", "fish", "fog",
] as const;
export type Layer = (typeof LAYERS)[number];
export type GradeSpec = [string, string, number];

export interface KeyLight {
  hour: number;
  sky: string[];
  grades: Record<Layer, GradeSpec>;
  mist: string;
  waterTint: string;
  glint: string;
  sun: string;
  /** Strength of the fixed horizon haze. */
  mistAlpha: number;
  /** Strength of the drifting fog banks. */
  fog: number;
  stars: number;
  /** 0 = lamps barely noticeable, 1 = lamps dominate. */
  night: number;
  /** Activity of daytime wildlife and pollen. */
  daylight: number;
  /** Strength of orange light bleeding from the horizon. */
  ember: number;
}

const NEUTRAL: GradeSpec = ["#ffffff", "#ffffff", 0];

const morning: Omit<KeyLight, "hour"> = {
  sky: SKY_STOPS,
  grades: Object.fromEntries(LAYERS.map((l) => [l, NEUTRAL])) as Record<Layer, GradeSpec>,
  mist: "#cbe0e4", waterTint: "#153c58", glint: "#b8dbe6", sun: "#fffdf0",
  mistAlpha: 1, fog: 0, stars: 0, night: 0, daylight: 1, ember: 0,
};

const night: Omit<KeyLight, "hour"> = {
  sky: ["#070e2a", "#0c173b", "#13244f", "#1d3666", "#2a4c7b", "#3d6890"],
  grades: {
    clouds: ["#56699c", "#1c2f62", 0.3],
    mountainFar: ["#5870a8", "#223a6e", 0.25],
    mountainMid: ["#4c639c", "#1b3164", 0.28],
    mountainNear: ["#46608f", "#142750", 0.35],
    forestFar: ["#3f5c86", "#14284f", 0.4],
    forestMid: ["#3a5880", "#0f2145", 0.4],
    forestNear: ["#3b5a80", "#0c1c3d", 0.36],
    trees: ["#4c6c94", "#0f2246", 0.26],
    castle: ["#7f8fc2", "#24376e", 0.16],
    terrain: ["#6a88b0", "#16294f", 0.16],
    foreground: ["#35507a", "#0a1836", 0.4],
    knight: ["#a3b1dc", "#33488a", 0.1],
    fish: ["#abc6f0", "#12386a", 0.16],
    fog: ["#5d7cae", "#5d7cae", 0],
  },
  mist: "#4d6fa0", waterTint: "#0a1c42", glint: "#a9c8f2", sun: "#ffb070",
  mistAlpha: 0.7, fog: 0.12, stars: 1, night: 1, daylight: 0, ember: 0,
};

export const KEY_LIGHTS: KeyLight[] = [
  { hour: 3.9, ...night },
  {
    hour: 5.2, // dawn
    sky: ["#28306b", "#434a8e", "#6a65a9", "#9983b8", "#cda2b9", "#f0c4b4"],
    grades: {
      clouds: ["#a79cce", "#c08cb4", 0.16],
      mountainFar: ["#9d9bd2", "#a88cbc", 0.24],
      mountainMid: ["#8585c0", "#7f74ae", 0.26],
      mountainNear: ["#7378b0", "#5f5f9c", 0.28],
      forestFar: ["#7079ac", "#6c68a2", 0.32],
      forestMid: ["#66739f", "#4c5188", 0.3],
      forestNear: ["#65759e", "#363f72", 0.24],
      trees: ["#7584ae", "#30386a", 0.18],
      castle: ["#a7a3d0", "#6a5c98", 0.14],
      terrain: ["#8d99bd", "#3f4474", 0.13],
      foreground: ["#596a94", "#1c2450", 0.3],
      knight: ["#b8b6e0", "#6a5c98", 0.08],
      fish: ["#b2baea", "#44488d", 0.12],
      fog: ["#cdbbdc", "#cdbbdc", 0],
    },
    mist: "#c0a9cf", waterTint: "#262f66", glint: "#e2c5dc", sun: "#ffc48c",
    mistAlpha: 1.7, fog: 0.75, stars: 0.35, night: 0.6, daylight: 0.25, ember: 0.35,
  },
  {
    hour: 6.9, // sunrise
    sky: ["#4a70b4", "#7d92c8", "#b9a2c6", "#efb0a6", "#ffc288", "#ffe3a0"],
    grades: {
      clouds: ["#ffd3c0", "#ffb08c", 0.2],
      mountainFar: ["#f2c4c4", "#ffb79a", 0.22],
      mountainMid: ["#d3adbc", "#e09c9c", 0.2],
      mountainNear: ["#c7a7a8", "#c48e8a", 0.18],
      forestFar: ["#dcb9a0", "#e8a884", 0.2],
      forestMid: ["#dbbb98", "#cc9474", 0.15],
      forestNear: ["#e2c096", "#a87858", 0.1],
      trees: ["#f3cc9c", "#a86844", 0.07],
      castle: ["#ffdcb4", "#ff9c64", 0.08],
      terrain: ["#f6d4a6", "#a86844", 0.05],
      foreground: ["#b39a94", "#4c3450", 0.16],
      knight: ["#ffe0c0", "#ff9c64", 0.05],
      fish: ["#ffebcc", "#ec9876", 0.06],
      fog: ["#ffdcbc", "#ffdcbc", 0],
    },
    mist: "#ffd2b0", waterTint: "#4a4a70", glint: "#ffdfae", sun: "#fff2c4",
    mistAlpha: 1.5, fog: 0.6, stars: 0, night: 0.22, daylight: 0.8, ember: 0.8,
  },
  { hour: 8.8, ...morning },
  { hour: 12.5, ...morning },
  {
    hour: 16, // afternoon
    sky: ["#467ab8", "#689dcb", "#95bfd6", "#c8d5cb", "#f0deb2", "#ffd995"],
    grades: {
      clouds: ["#fff0d2", "#ffdca0", 0.12],
      mountainFar: ["#fbe6cc", "#ffd8a4", 0.12],
      mountainMid: ["#f4deba", "#eac490", 0.1],
      mountainNear: ["#f6deb0", "#dcb478", 0.09],
      forestFar: ["#ffe6ac", "#e8c078", 0.1],
      forestMid: ["#ffe6a6", "#d8a850", 0.07],
      forestNear: ["#ffe4a2", "#c89040", 0.05],
      trees: ["#ffe6a6", "#e0a040", 0.05],
      castle: ["#ffeac0", "#ffb860", 0.07],
      terrain: ["#ffe8ae", "#e0a040", 0.04],
      foreground: ["#e8cca0", "#503828", 0.06],
      knight: ["#fff0d0", "#ffb860", 0.05],
      fish: ["#fff2d9", "#f5b77a", 0.05],
      fog: ["#ffe8bc", "#ffe8bc", 0],
    },
    mist: "#f4e0b8", waterTint: "#33506a", glint: "#ffeab0", sun: "#fff6cc",
    mistAlpha: 1, fog: 0, stars: 0, night: 0.08, daylight: 1, ember: 0.3,
  },
  {
    hour: 18.1, // sunset
    sky: ["#3b3d80", "#6d4e94", "#af6090", "#e87a68", "#ffa256", "#ffd47c"],
    grades: {
      clouds: ["#ffb09c", "#ff8468", 0.26],
      mountainFar: ["#dc96a6", "#e87c74", 0.26],
      mountainMid: ["#b07c9e", "#a85c80", 0.26],
      mountainNear: ["#9a7090", "#7c4672", 0.24],
      forestFar: ["#b88088", "#a4586c", 0.26],
      forestMid: ["#ac7c7a", "#7c4460", 0.22],
      forestNear: ["#b48272", "#5c3450", 0.18],
      trees: ["#d49672", "#6a3048", 0.13],
      castle: ["#f0b094", "#d05c50", 0.12],
      terrain: ["#dca680", "#7c3c48", 0.1],
      foreground: ["#805c74", "#2c1a40", 0.28],
      knight: ["#f6c4ac", "#e07050", 0.08],
      fish: ["#ffcfb5", "#963f62", 0.1],
      fog: ["#f0a490", "#f0a490", 0],
    },
    mist: "#f0a08c", waterTint: "#46305e", glint: "#ffc890", sun: "#ffe29a",
    mistAlpha: 1.1, fog: 0.15, stars: 0.04, night: 0.45, daylight: 0.45, ember: 1,
  },
  {
    hour: 19.4, // dusk
    sky: ["#1a2356", "#2e3372", "#524486", "#80568c", "#b06c84", "#d8917c"],
    grades: {
      clouds: ["#8c7cb0", "#8c5488", 0.24],
      mountainFar: ["#8478b0", "#6c5088", 0.28],
      mountainMid: ["#6c6ca4", "#483c74", 0.3],
      mountainNear: ["#606696", "#362f62", 0.32],
      forestFar: ["#606890", "#3a3060", 0.36],
      forestMid: ["#566488", "#281f4c", 0.34],
      forestNear: ["#566684", "#1f1b42", 0.3],
      trees: ["#687898", "#241c44", 0.22],
      castle: ["#9e98c0", "#4a3870", 0.15],
      terrain: ["#8290aa", "#2e264e", 0.14],
      foreground: ["#485478", "#140f30", 0.36],
      knight: ["#b8b4d8", "#4a3870", 0.08],
      fish: ["#b9b5e4", "#313e81", 0.16],
      fog: ["#8c78a8", "#8c78a8", 0],
    },
    mist: "#8a6f9c", waterTint: "#1f2354", glint: "#d8b4cc", sun: "#ffa860",
    mistAlpha: 0.9, fog: 0.15, stars: 0.5, night: 0.85, daylight: 0.08, ember: 0.4,
  },
  { hour: 20.8, ...night },
];
