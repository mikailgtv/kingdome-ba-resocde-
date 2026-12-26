import { WORLD } from "../config";
import { clamp } from "../core/math";

export const KNIGHT = {
  /** On the path directly outside the gate (the arch sits 10 px left of the castle centre). */
  spawnX: WORLD.castleX - 8,
  walkSpeed: 38,
  runSpeed: 94,
  /** Seconds to pivot before setting off the other way. */
  turnTime: 0.24,
  /** Distance kept from either end of the world. */
  margin: 40,
};

/**
 * Point-and-click movement along the walkable path, in world units.
 * The path runs in front of the castle walls and ends before the world edge, so the
 * knight has a single degree of freedom and cannot reach water, masonry or the void.
 */
export class CharacterController {
  x = KNIGHT.spawnX;
  facing: 1 | -1 = 1;
  running = false;
  target: number | null = null;
  turnLeft = 0;
  locked = false;

  get moving() {
    return !this.locked && this.target !== null && this.turnLeft <= 0;
  }

  moveTo(x: number, run: boolean) {
    const goal = clamp(x, KNIGHT.margin, WORLD.width - KNIGHT.margin);
    this.running = run;
    if (Math.abs(goal - this.x) < 1) {
      this.target = null;
      return goal;
    }
    this.target = goal;
    this.face(goal);
    return goal;
  }

  face(x: number) {
    const facing = x > this.x ? 1 : -1;
    if (facing !== this.facing) {
      this.facing = facing;
      // reversing mid-turn swings straight back instead of restarting the pivot
      this.turnLeft = KNIGHT.turnTime - this.turnLeft * (this.turnLeft > 0 ? 1 : 0);
    }
  }

  /** @returns distance covered this step */
  update(dt: number) {
    if (this.locked) return 0;
    if (this.turnLeft > 0) {
      this.turnLeft = Math.max(0, this.turnLeft - dt);
      return 0;
    }
    if (this.target === null) return 0;
    const step = (this.running ? KNIGHT.runSpeed : KNIGHT.walkSpeed) * dt;
    const left = Math.abs(this.target - this.x);
    if (step >= left) {
      this.x = this.target;
      this.target = null;
      return left;
    }
    this.x += step * this.facing;
    return step;
  }
}
