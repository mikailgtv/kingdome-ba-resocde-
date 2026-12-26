import { context, createSurface, type Ctx, type Surface } from "../core/surface";
import { clamp } from "../core/math";
import { WORLD } from "../config";
import type { DynamicLighting } from "../lighting/DynamicLighting";
import { CharacterAnimator } from "./CharacterAnimator";
import { CharacterController, KNIGHT } from "./CharacterController";
import { CLIP_ROWS, CLIPS, FRAME } from "./CharacterSprites";
import { CombatController, type PracticeObject } from "../combat/CombatController";
import { COMBAT, type Strike } from "../combat/CombatConfig";
import type { Enemy, EnemyManager } from "../enemies/EnemyManager";
import { PlayerProgression } from "../progression/PlayerProgression";

/** The player character: movement + animation + RPG stats + drawing. */
export class Knight {
  readonly controller = new CharacterController();
  readonly animator = new CharacterAnimator();
  readonly combat = new CombatController();
  readonly stats = new PlayerProgression();
  private practice: PracticeObject | null = null;
  private chasedEnemy: Enemy | null = null;
  private pose: Surface | null = null;
  private previousRow = -1;
  private previousFrame = -1;
  private previousVisual = -1;
  private dashActive = false;
  onFootstep: (running: boolean) => void = () => {};

  constructor() {
    // The dodge roll dashes along the path and grants brief invulnerability.
    this.combat.onDodge = (direction) => {
      this.controller.turnLeft = 0;
      this.controller.moveTo(
        clamp(this.controller.x + direction * COMBAT.dodge.distance, KNIGHT.margin, WORLD.width - KNIGHT.margin),
        true,
      );
      this.controller.running = true;
      this.dashActive = true;
      this.stats.invuln = Math.max(this.stats.invuln, COMBAT.dodge.invuln);
      this.practice = null;
      this.chasedEnemy = null;
    };
  }

  get x() {
    return this.controller.x;
  }

  get guarding() {
    return this.combat.action === "guard";
  }

  moveTo(x: number, run: boolean, practice: PracticeObject | null = null, enemy: Enemy | null = null) {
    if (this.stats.dead) return this.x;
    this.practice = practice;
    this.chasedEnemy = enemy;
    if (enemy) {
      const dir = enemy.x < this.x ? -1 : 1;
      const dist = Math.abs(enemy.x - this.x);
      x = dist <= 26 ? this.x : enemy.x - dir * 24;
      if (x === this.x) this.controller.face(enemy.x);
    } else if (practice) {
      const dir = practice.x < this.x ? -1 : 1;
      x = Math.abs(practice.x - this.x) <= COMBAT.practice.approach
        ? this.x : practice.x - dir * COMBAT.practice.approach;
      if (x === this.x) this.controller.face(practice.x);
    }
    return this.controller.moveTo(x, run);
  }

  guard(holding: boolean) {
    if (this.stats.dead) {
      this.combat.guard(false, this.controller.facing);
      return;
    }
    this.combat.guard(holding, this.controller.facing);
  }

  strike(kind: Strike) {
    if (this.stats.dead) return false;
    const started = this.combat.strike(kind, this.controller.facing, this.stats.royalCooldown);
    if (started) {
      this.practice = null;
      this.chasedEnemy = null;
    }
    return started;
  }

  /** Evasive roll toward the knight's current facing (or last move intent). */
  dodge() {
    if (this.stats.dead) return false;
    const started = this.combat.dodge(this.controller.facing, this.controller.facing);
    if (started) {
      this.practice = null;
      this.chasedEnemy = null;
    }
    return started;
  }

  update(dt: number, enemies?: EnemyManager) {
    const c = this.controller;
    if (this.stats.dead) {
      c.locked = true;
      c.target = null;
      this.practice = null;
      this.chasedEnemy = null;
      this.dashActive = false;
      this.combat.reset();
      return;
    }
    if (this.chasedEnemy) {
      if (this.chasedEnemy.dead) {
        this.chasedEnemy = null;
        c.target = null;
      } else {
        const dx = this.chasedEnemy.x - this.x;
        if (Math.abs(dx) <= 28) {
          c.face(this.chasedEnemy.x);
          c.target = null;
          if (!c.turnLeft) {
            this.strike("attack");
            this.chasedEnemy = null;
          }
        } else {
          c.moveTo(this.chasedEnemy.x - Math.sign(dx) * 22, true);
        }
      }
    }
    this.combat.update(dt, this.x, c.facing, enemies, this.stats.swordDamage, this.stats.waveDamage);
    // The dodge roll keeps control of the body so the dash can carry the knight.
    if (this.dashActive && this.combat.action === null) {
      this.dashActive = false;
      c.target = null;
    }
    c.locked = this.combat.action !== null && this.combat.action !== "dodge";
    const distance = c.update(dt);
    if (this.practice && !c.locked && !c.turnLeft && c.target === null) {
      if (!this.practice.rest) this.strike("attack");
      this.practice = null;
    }
    if (this.animator.update(dt, c, distance, this.combat)) this.onFootstep(c.running);
  }

  /** Grade just the visible cel instead of re-tinting a million-pixel atlas. */
  draw(ctx: Ctx, sheet: Surface, x: number, ground: number, light: DynamicLighting) {
    const { clip, frame } = this.animator;
    const facing = this.combat.action ? this.combat.direction : this.controller.facing;
    const row = CLIPS[clip].row + (facing < 0 ? CLIP_ROWS : 0);
    const changed = this.previousRow !== row || this.previousFrame !== frame || this.previousVisual !== this.stats.visualVersion;
    if (!this.pose) this.pose = createSurface(FRAME.w, FRAME.h);
    if (changed) {
      const cel = context(this.pose);
      cel.clearRect(0, 0, FRAME.w, FRAME.h);
      cel.drawImage(sheet, frame * FRAME.w, row * FRAME.h, FRAME.w, FRAME.h, 0, 0, FRAME.w, FRAME.h);
      this.previousRow = row;
      this.previousFrame = frame;
      this.previousVisual = this.stats.visualVersion;
    }
    // Brief blink during post-hit invulnerability, and translucent kneel while respawning
    if (this.stats.dead) {
      ctx.globalAlpha = 0.45;
      ctx.drawImage(light.lit(this.pose, "knight", changed), x - FRAME.anchorX, ground - FRAME.h + 7);
      ctx.globalAlpha = 1;
      return;
    }
    if (this.stats.invuln > 0 && Math.floor(this.stats.invuln * 18) % 2 === 0 && this.stats.hurtTimer > 0) {
      ctx.globalAlpha = 0.65;
    }
    ctx.drawImage(light.lit(this.pose, "knight", changed), x - FRAME.anchorX, ground - FRAME.h + 1);
    ctx.globalAlpha = 1;
  }
}
