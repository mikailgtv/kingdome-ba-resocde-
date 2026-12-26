/** All tunables for the clock. Hours are in-game hours, 0–24. */
export const TIME = {
  /** Real seconds for one full 24 h cycle at 1x. */
  cycleSeconds: 15 * 60,
  startHour: 8.6,
  speeds: [1, 2, 4] as const,
  /** Real seconds the clock takes to glide to a previewed stage. */
  previewSeconds: 2.6,
  sunrise: 5.7,
  sunset: 18.8,
  moonrise: 18.9,
  moonset: 5.5,
};

export type StageId = "sunrise" | "morning" | "afternoon" | "sunset" | "night" | "dawn";

/** `from` is where the stage begins; `preview` is its most characteristic hour. */
export const STAGES: { id: StageId; label: string; from: number; preview: number }[] = [
  { id: "dawn", label: "Dawn", from: 4.5, preview: 5.2 },
  { id: "sunrise", label: "Sunrise", from: 6, preview: 6.9 },
  { id: "morning", label: "Morning", from: 8, preview: 9.6 },
  { id: "afternoon", label: "Afternoon", from: 12.5, preview: 16 },
  { id: "sunset", label: "Sunset", from: 17, preview: 18.1 },
  { id: "night", label: "Night", from: 19.5, preview: 23 },
];
