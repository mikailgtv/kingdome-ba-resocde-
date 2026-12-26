import { CLIPS, type ClipName } from "./CharacterSprites";
import { KNIGHT, type CharacterController } from "./CharacterController";
import { combatClip, type CombatController } from "../combat/CombatController";

/** World distance per full two-step cycle; matched to leg reach so feet do not slide. */
const STRIDE = { walk: 20.5, run: 47 };
const STAND_SECONDS = 5;

export class CharacterAnimator {
  clip: ClipName = "stand";
  frame = 0;
  private phase = 0;
  private still = 0;

  /** @returns true on the frame a foot lands */
  update(dt: number, c: CharacterController, distance: number, combat: CombatController): boolean {
    if (combat.action) {
      // Heavy blows borrow the sword-swing row; the dodge roll borrows the run cycle.
      this.clip = combatClip(combat.action) ?? "idle";
      this.frame = combat.frame(CLIPS[this.clip].frames);
      this.still = 0;
      return false;
    }
    if (c.turnLeft > 0) {
      this.clip = "turn";
      const done = 1 - c.turnLeft / KNIGHT.turnTime;
      // `facing` is already the new direction, and its row holds the turn that starts from
      // that side, so play it backwards to arrive facing the right way
      this.frame = 2 - Math.min(2, Math.floor(done * 3));
      this.phase = 0;
      this.still = 0;
      return false;
    }
    if (c.moving) {
      const clip = c.running ? "run" : "walk";
      const starting = this.clip !== "walk" && this.clip !== "run";
      this.clip = clip;
      this.still = 0;
      if (starting) this.phase = 0.1;
      const before = Math.floor(this.phase * 2);
      this.phase += distance / STRIDE[clip];
      const landed = Math.floor(this.phase * 2) !== before;
      this.phase %= 1;
      this.frame = Math.floor(this.phase * CLIPS[clip].frames);
      return landed;
    }
    this.still += dt;
    // stand quietly, then glance around, then stand again
    const idleLength = CLIPS.idle.frames / 5;
    const t = this.still % (STAND_SECONDS + idleLength);
    this.clip = t < STAND_SECONDS ? "stand" : "idle";
    this.frame =
      this.clip === "stand"
        ? Math.floor(t * 6) % CLIPS.stand.frames
        : Math.min(CLIPS.idle.frames - 1, Math.floor((t - STAND_SECONDS) * 5));
    return false;
  }
}
