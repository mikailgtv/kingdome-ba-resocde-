import type { Enemy, EnemyManager } from "../enemies/EnemyManager";
import type { ArrowShot } from "../villagers/VillagerManager";

export interface Arrow {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  age: number;
  facing: 1 | -1;
}

/** Handles archer arrows in flight and clean hit detection against moving enemies. */
export class DefenseSystem {
  readonly arrows: Arrow[] = [];

  fire(shot: ArrowShot) {
    const dx = shot.target.x - shot.fromX;
    const dist = Math.max(18, Math.abs(dx));
    const travel = Math.min(0.82, Math.max(0.2, dist / 285));
    const gravity = 260;
    const vx = dx / travel;
    const vy = (16 - shot.fromY - 0.5 * gravity * travel * travel) / travel;
    if (this.arrows.length > 40) this.arrows.shift();
    this.arrows.push({
      x: shot.fromX, y: shot.fromY, vx, vy, damage: shot.damage, age: 0, facing: dx >= 0 ? 1 : -1,
    });
  }

  update(dt: number, enemies: EnemyManager) {
    const gravity = 260;
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const a = this.arrows[i];
      a.age += dt;
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.vy -= gravity * dt; // y is height above ground (positive up)

      let hit: Enemy | null = null;
      for (const e of enemies.list) {
        if (e.dead) continue;
        if (Math.abs(e.x - a.x) <= 14 && a.y >= 0 && a.y <= 44) {
          hit = e;
          break;
        }
      }
      if (hit) {
        enemies.damageEnemy(hit, a.damage, a.facing, false, 40);
        this.arrows.splice(i, 1);
      } else if (a.y <= 0 || a.age >= 1.6) {
        this.arrows.splice(i, 1);
      }
    }
  }

  clear() {
    this.arrows.length = 0;
  }
}
