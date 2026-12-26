import { rgb } from "../core/pixel";

export const SKY_STOPS = ["#3f74b8", "#5590cc", "#72abd9", "#9cc8e3", "#c9e0e6", "#eee8d4"];
export const HAZE = rgb("#a9c8df");

export const LEAF_RAMPS = {
  oak: ["#17302b", "#23472f", "#346138", "#4f7f3c", "#759e43", "#a6bd55"].map((h) => rgb(h)),
  olive: ["#24301f", "#3a4a27", "#56662d", "#7a8434", "#a1a23f", "#cbbd58"].map((h) => rgb(h)),
  autumn: ["#3b2426", "#5e342a", "#87482b", "#b06530", "#d28a38", "#ebb552"].map((h) => rgb(h)),
  pine: ["#0f2429", "#163431", "#1f4737", "#2d5d3d", "#447544", "#6a934e"].map((h) => rgb(h)),
};
export type LeafKind = keyof typeof LEAF_RAMPS;

export const BARK = ["#1f161b", "#3a2627", "#573a2e", "#7a5539"].map((h) => rgb(h));

export const STONE = ["#3d3847", "#5d5561", "#837778", "#a89a8b", "#c8b89c", "#e2d3b0", "#f3e8c8"].map((h) => rgb(h));
export const ROOF = ["#172238", "#213757", "#2e5274", "#41718c", "#6196a0", "#91bbb2"].map((h) => rgb(h));
export const WOOD = ["#22151a", "#412520", "#65392a", "#8b5635", "#b07a45"].map((h) => rgb(h));
export const GOLD = ["#8a5a24", "#c8902f", "#f2c84b", "#fff0a8"].map((h) => rgb(h));
export const CRIMSON = ["#4f1426", "#8a1f2d", "#bd3434", "#e25c45"].map((h) => rgb(h));
export const GLOW = ["#c4561f", "#f08c2e", "#ffc450", "#fff1a6"].map((h) => rgb(h));

export const GRASS = ["#1d3626", "#2d5130", "#447033", "#628e37", "#88aa3f", "#b6c755", "#dfe27d"].map((h) => rgb(h));
export const SOIL = ["#1d1418", "#31201f", "#492e26", "#64402d", "#815636", "#9e7045"].map((h) => rgb(h));
export const ROCK = ["#2b2a35", "#47444f", "#696369", "#918885", "#bbb1a1"].map((h) => rgb(h));
