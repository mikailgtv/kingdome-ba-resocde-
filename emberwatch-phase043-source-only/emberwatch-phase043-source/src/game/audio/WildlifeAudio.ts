/** Coordinates ambient wildlife audio damping during active raids and bird scatter reactions. */
export class WildlifeAudio {
  private scatterTimer = 0;

  get birdScatterBoost() {
    return this.scatterTimer > 0 ? 1 + this.scatterTimer * 1.4 : 1;
  }

  triggerCombatDisturbance() {
    this.scatterTimer = Math.min(2.5, this.scatterTimer + 1.2);
  }

  update(dt: number) {
    this.scatterTimer = Math.max(0, this.scatterTimer - dt);
  }

  /** Dims daytime/nighttime wildlife channels gracefully during intense raids so combat audio remains clear. */
  wildlifeScale(raidActive: boolean): number {
    return raidActive ? 0.35 : 1;
  }
}
