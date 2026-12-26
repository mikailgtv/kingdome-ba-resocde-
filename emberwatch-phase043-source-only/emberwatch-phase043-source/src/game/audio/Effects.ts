import type { CombatSound } from "../combat/CombatController";
import type { BuildingSound } from "../buildings/BuildingManager";
import type { VillagerSound } from "../villagers/VillagerManager";
import type { EnemySound } from "../enemies/EnemyManager";
import type { RiftSound } from "../enemies/RiftSystem";
import { grain, tone } from "./synth";

export type Cue = CombatSound | BuildingSound | VillagerSound | EnemySound | RiftSound | "coin" | "upgrade" | "dawnReward" | "milestone";

const SPACING: Record<Cue, number> = {
  coin: 0.13, upgrade: 0.8, guard: 0.32, sword: 0.26, charge: 0.75, wave: 0.75, hit: 0.12, break: 0.2,
  perfect: 0.6, guardBreak: 1.0, milestone: 1.5,
  chop: 0.45, mine: 0.48, build: 0.38, farm: 0.85, bow: 0.22, guardHit: 0.2,
  enemyAttack: 0.24, wallHit: 0.26, wallBreak: 0.65, enemyDie: 0.22, knightHit: 0.32,
  raidWarn: 3.0, dawnReward: 2.0,
  demonEmerge: 0.5, demonStep: 0.34, growl: 1.6, smash: 0.7,
  commanderRoar: 2.2, wallBreach: 1.2, moraleBreak: 2.0,
  warlockPulse: 2.4, bossRoar: 2.6, castleHit: 0.5, bossPhase: 1.6,
  rumble: 2.6, crack: 1.4, riftOpen: 2.2, fireErupt: 1.5, riftClose: 2.4,
};

/** All one-shots share the limiter and a noise buffer with the soundscape. */
export class Effects {
  private next: Partial<Record<Cue, number>> = {};

  constructor(private ctx: AudioContext, private out: AudioNode, private noise: AudioBuffer) {}

  play(cue: Cue) {
    const { ctx, out } = this;
    const t = ctx.currentTime + 0.008;
    if (t < (this.next[cue] ?? 0)) return;
    this.next[cue] = t + SPACING[cue];
    const pitch = 0.97 + Math.random() * 0.06;
    const ring = (delay: number, hz: number, length: number, gain: number, end = hz) => {
      tone(ctx, out, t + delay, length, gain, 0, [[0, hz], [1, end]]);
    };
    const sound = (delay: number, hz: number, length: number, level: number, attack = 0.005) => {
      grain(ctx, out, this.noise, { delay, length, attack, level, freq: hz * pitch, q: 0.75, type: "bandpass", pan: 0 });
    };
    switch (cue) {
      case "coin":
        ring(0, 1318, 0.082, 0.075);
        ring(0.056, 1976, 0.19, 0.053);
        ring(0.058, 3952, 0.1, 0.009);
        break;
      case "guard":
        sound(0, 890, 0.12, 0.34);
        ring(0, 361 * pitch, 0.13, 0.063, 330);
        ring(0, 1840 * pitch, 0.22, 0.025);
        break;
      case "sword":
        sound(0, 3700, 0.22, 0.13, 0.024);
        sound(0.025, 880, 0.21, 0.26, 0.037);
        ring(0.02, 510 * pitch, 0.11, 0.042, 190);
        break;
      case "charge":
        ring(0, 220, 0.44, 0.065, 660);
        ring(0.11, 660, 0.34, 0.04, 1320);
        sound(0.01, 2800, 0.45, 0.07, 0.38);
        break;
      case "wave":
        sound(0, 900, 0.47, 0.29, 0.042);
        ring(0, 230, 0.32, 0.16, 66);
        ring(0.07, 988, 0.38, 0.035);
        ring(0.41, 147, 0.22, 0.08, 58);
        sound(0.41, 650, 0.25, 0.13);
        break;
      case "break":
        sound(0.02, 2100, 0.16, 0.24);
        sound(0.07, 1470, 0.19, 0.16);
        sound(0.12, 780, 0.15, 0.13);
        ring(0, 165, 0.1, 0.085, 85);
        break;
      case "hit":
        sound(0.02, 450, 0.12, 0.29);
        ring(0.01, 180 * pitch, 0.12, 0.11, 87);
        break;
      case "upgrade":
        for (const [i, f] of [392, 494, 587, 784, 988, 1175].entries()) {
          ring(i * 0.189, f, 0.42, 0.07);
          ring(i * 0.189, f * 2, 0.25, 0.024);
          if (i < 4) sound(i * 0.189, 560, 0.14, 0.13);
        }
        break;
      case "chop":
        sound(0, 620, 0.09, 0.14, 0.004);
        ring(0, 155 * pitch, 0.09, 0.055, 92);
        break;
      case "mine":
        ring(0, 2180 * pitch, 0.14, 0.032, 1980);
        sound(0.01, 1450, 0.09, 0.11, 0.004);
        break;
      case "build":
        sound(0, 740, 0.08, 0.13, 0.004);
        ring(0.01, 290 * pitch, 0.08, 0.048, 210);
        break;
      case "farm":
        sound(0, 2400, 0.16, 0.045, 0.03);
        break;
      case "bow":
        ring(0, 240 * pitch, 0.09, 0.045, 420);
        sound(0.015, 2900, 0.14, 0.085, 0.015);
        break;
      case "guardHit":
        sound(0, 1300, 0.13, 0.22, 0.004);
        ring(0, 920 * pitch, 0.18, 0.05, 640);
        break;
      case "enemyAttack":
        sound(0, 420, 0.15, 0.16, 0.018);
        ring(0, 140 * pitch, 0.14, 0.06, 78);
        break;
      case "wallHit":
        sound(0, 280, 0.18, 0.25, 0.006);
        ring(0, 118 * pitch, 0.16, 0.095, 62);
        break;
      case "wallBreak":
        sound(0, 320, 0.35, 0.3, 0.01);
        sound(0.09, 920, 0.26, 0.18, 0.01);
        ring(0, 96, 0.34, 0.11, 44);
        break;
      case "enemyDie":
        sound(0, 520, 0.22, 0.14, 0.015);
        ring(0, 210 * pitch, 0.24, 0.075, 64);
        break;
      case "knightHit":
        sound(0, 620, 0.16, 0.25, 0.005);
        ring(0, 260 * pitch, 0.16, 0.085, 110);
        break;
      case "raidWarn":
        // Low resonant watch-horn fifth
        tone(ctx, out, t, 1.35, 0.09, 0, [[0, 146], [0.15, 148], [1, 144]], "triangle");
        tone(ctx, out, t + 0.06, 1.3, 0.055, 0, [[0, 220], [1, 216]], "sawtooth");
        break;
      case "dawnReward":
        for (const [i, f] of [523, 659, 784, 1046].entries()) {
          ring(i * 0.14, f, 0.45, 0.065);
        }
        break;
      case "demonEmerge":
        sound(0, 320, 0.4, 0.3, 0.05);
        sound(0.05, 1500, 0.3, 0.14, 0.03);
        ring(0, 120 * pitch, 0.42, 0.13, 58);
        ring(0.16, 260 * pitch, 0.3, 0.06, 96);
        break;
      case "demonStep":
        sound(0, 190, 0.14, 0.22, 0.006);
        ring(0, 72 * pitch, 0.16, 0.1, 44);
        break;
      case "growl":
        tone(ctx, out, t, 0.85, 0.055, 0, [[0, 96], [0.35, 128], [1, 74]], "sawtooth");
        sound(0.02, 420, 0.6, 0.055, 0.24);
        break;
      case "smash":
        sound(0, 150, 0.4, 0.36, 0.008);
        sound(0.04, 620, 0.28, 0.2, 0.01);
        ring(0, 58, 0.4, 0.16, 34);
        sound(0.12, 1400, 0.22, 0.12);
        break;
      case "rumble":
        sound(0, 78, 1.5, 0.3, 0.42);
        sound(0.1, 132, 1.3, 0.16, 0.5);
        ring(0, 44, 1.4, 0.1, 38);
        break;
      case "crack":
        sound(0, 900, 0.2, 0.22, 0.006);
        sound(0.05, 2400, 0.16, 0.13, 0.004);
        ring(0.02, 165 * pitch, 0.18, 0.1, 88);
        break;
      case "riftOpen":
        sound(0, 260, 0.7, 0.32, 0.1);
        ring(0, 96, 0.62, 0.14, 150);
        ring(0.2, 320, 0.5, 0.07, 620);
        sound(0.3, 1800, 0.4, 0.1, 0.16);
        break;
      case "fireErupt":
        sound(0, 1100, 0.42, 0.2, 0.05);
        sound(0.04, 520, 0.34, 0.16, 0.03);
        ring(0.02, 210 * pitch, 0.3, 0.075, 120);
        break;
      case "riftClose":
        sound(0, 420, 0.9, 0.2, 0.3);
        ring(0, 150, 0.8, 0.1, 52);
        sound(0.3, 820, 0.3, 0.08, 0.12);
        break;
      case "commanderRoar":
        // A towering, layered roar: sub growl, snarl sweep and a crack of embers
        tone(ctx, out, t, 1.15, 0.11, 0, [[0, 82], [0.3, 118], [0.75, 60], [1, 44]], "sawtooth");
        tone(ctx, out, t + 0.05, 0.9, 0.06, 0, [[0, 164], [0.4, 210], [1, 96]], "square");
        sound(0, 300, 0.9, 0.16, 0.18);
        sound(0.12, 1100, 0.4, 0.1, 0.03);
        ring(0.05, 56, 1.0, 0.12, 40);
        break;
      case "wallBreach":
        // Stone shatters and the rubble crashes down
        sound(0, 340, 0.4, 0.32, 0.01);
        sound(0.07, 1050, 0.3, 0.2, 0.01);
        ring(0, 88, 0.42, 0.13, 40);
        sound(0.2, 640, 0.5, 0.14, 0.03);
        sound(0.34, 420, 0.4, 0.1, 0.05);
        break;
      case "perfect":
        // Bright metallic ting: the signature of a perfectly timed guard
        ring(0, 1244, 0.16, 0.085);
        ring(0.02, 1864, 0.28, 0.05);
        sound(0, 900, 0.1, 0.14, 0.004);
        break;
      case "guardBreak":
        sound(0, 300, 0.24, 0.26, 0.01);
        ring(0, 140, 0.3, 0.1, 70);
        break;
      case "milestone":
        ring(0, 659, 0.3, 0.06);
        ring(0.1, 988, 0.4, 0.05);
        break;
      case "moraleBreak":
        // The horde's will collapses into a fading wail
        tone(ctx, out, t, 0.9, 0.07, 0, [[0, 220], [0.45, 120], [1, 62]], "sawtooth");
        tone(ctx, out, t + 0.12, 0.7, 0.04, 0, [[0, 300], [1, 90]], "triangle");
        sound(0.05, 520, 0.5, 0.07, 0.2);
        break;
    }
  }
}