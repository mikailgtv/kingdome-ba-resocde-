import { clamp } from "../core/math";
import type { EnemyManager } from "../enemies/EnemyManager";
import { COMBAT, COMBO, PRACTICE_GROUNDS, STAMINA, type Action, type Facing, type PracticeKind, type Strike } from "./CombatConfig";

/** Popup anchor height for the crit label. */
function ENEMY_TOP(e: { kind: string }): number {
  return e.kind === "overlord" ? 120 : e.kind === "commander" ? 92 : e.kind === "brute" ? 80 : 44;
}

export type CombatSound = "guard" | "sword" | "charge" | "wave" | "hit" | "break" | "perfect" | "guardBreak";

export interface PracticeObject {
  x: number;
  kind: PracticeKind;
  damage: number;
  rest: number;
  recoil: number;
  direction: Facing;
}

/** Which atlas row the animator should borrow for each combat action. */
export function combatClip(action: Action | null): "guard" | "attack" | "royal" | "run" | null {
  if (action === "heavy") return "attack";
  if (action === "dodge") return "run";
  return action;
}

/** Actions never overwrite the knight's travel order. The animator borrows the
 * body until recovery; range checks and sound are tied to the contact frame.
 * Phase 04.2 adds stamina, light-combos with a wide finisher, heavy blows and
 * an evasive dodge roll with brief invulnerability. */
export class CombatController {
  action: Action | null = null;
  elapsed = 0;
  cooldown = 0;
  direction: Facing = 1;
  stamina = STAMINA.max;
  /** 0 = no chain; 1..3 counts light attacks inside the combo window. */
  comboStep = 0;
  private comboTimer = 0;
  private held = false;
  private lowering = 0;
  private reached = new Set<PracticeObject>();
  private reachedEnemies = new Set<number>();
  onSound: (cue: CombatSound) => void = () => {};
  onCombatNoise: () => void = () => {};
  /** Fired the instant a dodge starts so the knight can dash + gain i-frames. */
  onDodge: (direction: Facing) => void = () => {};
  onExhausted: () => void = () => {};
  /** Stamina multiplier from knight progression (set by the knight each frame). */
  staminaMult = 1;
  /** Queued strike (input buffering): started the instant the current action recovers. */
  private queued: Strike | null = null;
  /** Lockout after a guard break: the knight cannot raise his shield right away. */
  guardLock = 0;
  /** True while holding guard — with `elapsed` this drives perfect-guard timing. */
  get guardRaised() {
    return this.action === "guard" && this.held;
  }
  readonly objects: PracticeObject[] = PRACTICE_GROUNDS.map(item => ({
    ...item, damage: 0, rest: 0, recoil: 0, direction: 1,
  }));

  get wave() {
    if (this.action !== "royal") return -1;
    return (this.elapsed - COMBAT.royal.hit) / COMBAT.royal.travel;
  }

  get waveDistance() {
    return 20 + clamp(this.wave, 0, 1) * (COMBAT.royal.reach - 20);
  }

  get maxStamina() {
    return Math.round(STAMINA.max * this.staminaMult);
  }

  get exhausted() {
    return this.stamina < STAMINA.exhaustLock;
  }

  /** Blocking drains shield stamina; a broken guard leaves the knight open. */
  drainBlockStamina(cost: number): boolean {
    if (this.stamina < cost) {
      // Guard break: shield drops, brief lockout before it can be raised again.
      this.action = null;
      this.held = false;
      this.guardLock = 0.65;
      this.onSound("guardBreak");
      return false;
    }
    this.stamina = Math.max(0, this.stamina - cost);
    return true;
  }

  objectAt(x: number, above: number) {
    return this.objects.find(o => !o.rest && Math.abs(x - o.x) < 14 && above >= -3 && above < (o.kind === "target" ? 41 : 26));
  }

  guard(hold: boolean, facing: Facing) {
    this.held = hold;
    if (hold && this.action === null) {
      this.action = "guard";
      this.direction = facing;
      this.elapsed = this.lowering = 0;
      this.onSound("guard");
    }
  }

  private affordable(cost: number): boolean {
    if (this.stamina < cost) {
      if (!this.exhausted || this.stamina < STAMINA.exhaustLock) this.onExhausted();
      return false;
    }
    return true;
  }

  strike(kind: Strike, facing: Facing, royalCooldown = COMBAT.royal.cooldown) {
    // Input buffering: a strike pressed during the last stretch of recovery chains cleanly.
    if (this.action && this.action !== "guard" && this.action !== "dodge") {
      const remaining = COMBAT[this.action].duration - this.elapsed;
      if (remaining <= 0.22 && kind !== "royal") {
        this.queued = kind;
        return true;
      }
      return false;
    }
    if (this.action && !(this.action === "guard" && !this.held)) return false;
    if (kind === "royal" && this.cooldown > 0) return false;
    if (kind === "royal" && !this.affordable(STAMINA.royalCost)) return false;
    if (kind === "heavy" && !this.affordable(STAMINA.heavyCost)) return false;
    if (kind === "attack" && !this.affordable(STAMINA.lightCost)) return false;

    // Chain light attacks that land inside the combo window; anything else restarts.
    if (kind === "attack") {
      this.comboStep = this.comboTimer > 0 && this.comboStep < COMBO.steps ? this.comboStep + 1 : 1;
    } else if (this.action !== "guard") {
      this.comboStep = 0;
    }
    this.comboTimer = kind === "attack" ? COMBO.window : 0;

    this.action = kind;
    this.direction = facing;
    this.elapsed = 0;
    this.reached.clear();
    this.reachedEnemies.clear();
    this.stamina = Math.max(0, this.stamina - (kind === "attack" ? STAMINA.lightCost : kind === "heavy" ? STAMINA.heavyCost : STAMINA.royalCost));
    if (kind === "royal") {
      this.cooldown = royalCooldown;
      this.onSound("charge");
    }
    return true;
  }

  /** Evasive roll in `direction`; brief invulnerability is granted by the knight. */
  dodge(direction: Facing, facing: Facing) {
    if (this.action && !(this.action === "guard" && !this.held)) return false;
    if (!this.affordable(STAMINA.dodgeCost)) return false;
    this.action = "dodge";
    this.direction = direction;
    this.comboStep = 0;
    this.comboTimer = 0;
    this.elapsed = 0;
    this.reached.clear();
    this.reachedEnemies.clear();
    this.stamina = Math.max(0, this.stamina - STAMINA.dodgeCost);
    void facing;
    this.onDodge(direction);
    return true;
  }

  /** Clears any ongoing action (used on death and respawn). */
  reset() {
    this.action = null;
    this.elapsed = 0;
    this.comboStep = 0;
    this.comboTimer = 0;
    this.stamina = this.maxStamina;
    this.cooldown = 0;
    this.held = false;
    this.queued = null;
    this.guardLock = 0;
  }

  frame(count: number) {
    if (!this.action) return 0;
    if (this.action === "guard") {
      const { raise, lower } = COMBAT.guard;
      if (this.lowering) return Math.max(0, 2 - Math.floor(this.lowering / lower * 3));
      if (this.elapsed < raise) return Math.floor(this.elapsed / raise * 3);
      return 3 + (Math.floor((this.elapsed - raise) * 6) % (count - 3));
    }
    return Math.min(count - 1, Math.floor(this.elapsed * count / COMBAT[this.action].duration));
  }

  update(dt: number, x: number, facing: Facing, enemies?: EnemyManager, swordDamage = 24, waveDamage = 55, royalCooldown = COMBAT.royal.cooldown) {
    const passedRoyalCooldown = royalCooldown;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    if (this.comboTimer === 0 && this.action !== "attack") this.comboStep = 0;
    // Recovery: slower while holding a shield up
    this.guardLock = Math.max(0, this.guardLock - dt);
    const regen = this.action === "guard" && this.held ? STAMINA.regenGuard : STAMINA.regen;
    if (this.action !== "royal") this.stamina = Math.min(this.maxStamina, this.stamina + regen * dt);
    for (const o of this.objects) {
      o.recoil = Math.max(0, o.recoil - dt);
      if (o.rest > 0) {
        o.rest = Math.max(0, o.rest - dt);
        if (!o.rest) o.damage = 0;
      }
    }
    if (this.action === null) return;
    const previous = this.elapsed;
    this.elapsed += dt;
    if (this.action === "guard") {
      if (this.held) this.lowering = 0;
      else if (this.elapsed >= COMBAT.guard.raise + 0.06) this.lowering += dt;
      if (this.lowering >= COMBAT.guard.lower) this.action = null;
      return;
    }
    if (this.action === "dodge") {
      if (this.elapsed >= COMBAT.dodge.duration) this.action = null;
      return;
    }

    const move = COMBAT[this.action];
    const special = this.action === "royal";
    const heavy = this.action === "heavy";
    if (previous < move.hit && this.elapsed >= move.hit) {
      this.onSound(special ? "wave" : "sword");
      this.onCombatNoise();
    }
    if (this.elapsed >= move.hit && previous < move.hit + (special ? COMBAT.royal.travel : 0.09)) {
      const finisher = !special && !heavy && this.comboStep >= COMBO.steps;
      let reach = special ? this.waveDistance : heavy ? COMBAT.heavy.reach : move.reach;
      if (finisher) reach += COMBO.finisherReach;
      const damage = special ? waveDamage : heavy ? swordDamage * STAMINA.heavyDamage
        : swordDamage * (finisher ? COMBO.finisherBonus : Math.pow(COMBO.stepBonus, Math.max(0, this.comboStep - 1)));
      const knockback = special ? 175 : heavy ? STAMINA.heavyKnockback : finisher ? COMBO.finisherKnockback : 110;
      for (const o of this.objects) {
        const distance = (o.x - x) * this.direction;
        if (o.rest || distance < -4 || distance > reach || this.reached.has(o)) continue;
        this.reached.add(o);
        o.recoil = 0.48;
        o.direction = this.direction;
        if (o.kind === "crate") {
          o.damage += special ? COMBAT.practice.hitsToBreak : heavy ? 2 : 1;
          if (o.damage >= COMBAT.practice.hitsToBreak) o.rest = COMBAT.practice.restore;
        }
        this.onSound(o.rest ? "break" : "hit");
      }
      if (enemies) {
        for (const e of enemies.list) {
          if (e.dead || this.reachedEnemies.has(e.id)) continue;
          const distance = (e.x - x) * this.direction;
          if (distance < -8 || distance > reach + 8) continue;
          this.reachedEnemies.add(e.id);
          const crit = !special && (finisher ? Math.random() < 0.35 : Math.random() < 0.08);
          enemies.damageEnemy(e, crit ? Math.round(damage * 1.4) : damage, this.direction, special, knockback);
          if (crit) enemies.addPopup(e.x, ENEMY_TOP(e), "CRIT!", "#ffd85a");
        }
      }
    }
    if (this.elapsed >= move.duration) {
      this.action = null;
      if (this.queued) {
        const queued = this.queued;
        this.queued = null;
        if (this.strike(queued, facing, royalCooldownParam())) return;
      }
      if (this.held) this.guard(true, facing);
    }

    function royalCooldownParam() {
      return passedRoyalCooldown;
    }
  }

  /** Restores full stamina (respawn). */
  refillStamina() {
    this.stamina = this.maxStamina;
  }
}
