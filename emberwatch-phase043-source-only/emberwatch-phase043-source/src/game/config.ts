/** World-space constants. Units are art pixels. */
export const WORLD = {
  width: 3200,
  castleX: 1600,
  /** Half-width around the castle kept free of tall vegetation. */
  castleClearance: 170,
  /** Depth of the earth bank between walkable surface and water. */
  bankDepth: 22,
  seed: 1187,
};

export const CAMERA = {
  /** Art rows / columns targeted at the default zoom. */
  targetHeight: 330,
  targetWidth: 360,
  zoomOutSteps: 1,
  zoomInSteps: 3,
  keySpeed: 190,
};

/** Parallax factor per depth layer (0 = infinitely far, 1 = playfield). */
export const DEPTH = {
  mountainFar: 0.05,
  mountainMid: 0.1,
  mountainNear: 0.18,
  forestFar: 0.3,
  forestMid: 0.46,
  forestNear: 0.68,
  brush: 0.86,
  playfield: 1,
  foreground: 1.28,
};
