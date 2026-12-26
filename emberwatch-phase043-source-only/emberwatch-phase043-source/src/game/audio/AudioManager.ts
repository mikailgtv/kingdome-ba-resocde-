import { clamp } from "../core/math";
import { AmbientAudio } from "./AmbientAudio";
import { Effects, type Cue } from "./Effects";
import { footstep } from "./synth";

export interface AudioFrame {
  dt: number;
  hour: number;
  torchPresence: number;
  wildlifeScale?: number;
}

/** Owns the audio device: unlock, master volume, mute, suspend. Silent until `unlock()`. */
export class AudioManager {
  volume = 0.6;
  muted = false;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambience: AmbientAudio | null = null;
  private steps: GainNode | null = null;
  private effects: Effects | null = null;
  private onVisibility = () => {
    if (document.hidden) void this.ctx?.suspend();
    else void this.ctx?.resume();
  };

  get active() {
    return this.ctx?.state === "running";
  }
  /** Read-only view of the output for meters and tests. */
  get output() {
    return this.ctx && this.master ? { ctx: this.ctx, node: this.master } : null;
  }

  /** Must be called from a user gesture; browsers block sound before one. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended" && !document.hidden) void this.ctx.resume();
      return;
    }
    if (typeof AudioContext === "undefined") return;
    try {
      const ctx = new AudioContext();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.ratio.value = 6;
      this.master = ctx.createGain();
      this.master.gain.value = 0;
      limiter.connect(this.master).connect(ctx.destination);
      this.steps = ctx.createGain();
      this.steps.gain.value = 0.5;
      this.steps.connect(limiter);
      this.ambience = new AmbientAudio(ctx, limiter);
      this.effects = new Effects(ctx, limiter, this.ambience.white);
      this.ctx = ctx;
      void ctx.resume();
      this.applyVolume(1.2);
      document.addEventListener("visibilitychange", this.onVisibility);
    } catch {
      this.ctx = null; // no audio device: the game simply stays silent
    }
  }

  setVolume(v: number) {
    this.volume = clamp(v, 0, 1);
    this.applyVolume(0.05);
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.applyVolume(0.08);
  }

  update(f: AudioFrame) {
    if (!this.active) return;
    this.ambience!.update(f.dt, f.hour, f.torchPresence, false, f.wildlifeScale ?? 1);
  }

  play(cue: Cue) {
    if (!this.muted && this.volume > 0) this.effects?.play(cue);
  }

  /** @param offset -1..1 across the view; beyond that the step fades with distance */
  footstep(running: boolean, offset: number) {
    if (!this.active || this.muted || Math.abs(offset) > 2) return;
    this.steps!.gain.value = 0.5 * clamp(2 - Math.abs(offset), 0, 1);
    footstep(this.ctx!, this.steps!, this.ambience!.white, running, offset * 0.6);
  }

  destroy() {
    document.removeEventListener("visibilitychange", this.onVisibility);
    void this.ctx?.close();
    this.ctx = null;
    this.effects = this.ambience = this.master = this.steps = null;
  }

  private applyVolume(fade: number) {
    if (!this.ctx || !this.master) return;
    // squared curve: slider travel matches perceived loudness
    const level = this.muted ? 0 : this.volume * this.volume * 1.6;
    this.master.gain.setTargetAtTime(level, this.ctx.currentTime, fade);
  }
}
