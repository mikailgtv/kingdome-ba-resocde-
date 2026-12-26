import { mod } from "../core/math";
import { STAGES, TIME, type StageId } from "./TimeConfig";

export function stageAt(hour: number): StageId {
  let id: StageId = "night"; // before the first stage of the day it is still night
  for (const s of STAGES) if (hour >= s.from) id = s.id;
  return id;
}

/** Continuous clock. Knows nothing about rendering or audio. */
export class DayNightCycle {
  hour = TIME.startHour;
  paused = false;
  speed = 1;
  private glide: { from: number; span: number; t: number } | null = null;

  get stage() {
    return stageAt(this.hour);
  }
  get gliding() {
    return this.glide !== null;
  }

  update(dt: number) {
    if (this.glide) {
      const g = this.glide;
      g.t = Math.min(1, g.t + dt / TIME.previewSeconds);
      const e = g.t * g.t * (3 - 2 * g.t);
      this.hour = mod(g.from + g.span * e, 24);
      if (g.t >= 1) this.glide = null;
      return;
    }
    if (!this.paused) this.hour = mod(this.hour + (dt * this.speed * 24) / TIME.cycleSeconds, 24);
  }

  /** Winds the clock forward to an hour, so lighting still passes through every stage between. */
  glideTo(hour: number) {
    this.glide = { from: this.hour, span: mod(hour - this.hour, 24), t: 0 };
  }

  /** 0 at sunrise, 1 at sunset; outside that range the sun is down. */
  get sunProgress() {
    return (this.hour - TIME.sunrise) / (TIME.sunset - TIME.sunrise);
  }
  get moonProgress() {
    return mod(this.hour - TIME.moonrise, 24) / mod(TIME.moonset - TIME.moonrise, 24);
  }
}
