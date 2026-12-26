/** Shared wind field so grass, trees, flags and smoke move together. Range about -1..1. */
export function wind(x: number, t: number) {
  const gust = 0.6 + 0.4 * Math.sin(t * 0.23 + x * 0.002);
  return (Math.sin(t * 1.3 - x * 0.018) * 0.65 + Math.sin(t * 2.7 - x * 0.047) * 0.35) * gust;
}
