import { clamp } from "../core/math";
import { birdSong, cricket, dove, forestImpulse, grain, noiseBuffer, owl } from "./synth";

export interface AmbienceMix {
  wind: number;
  leaves: number;
  water: number;
  birds: number;
  forest: number;
  crickets: number;
  insects: number;
  owl: number;
  torch: number;
}
const CHANNELS: (keyof AmbienceMix)[] = ["wind", "leaves", "water", "birds", "forest", "crickets", "insects", "owl", "torch"];

/** hour, then levels in CHANNELS order. Blended linearly between rows. */
const MIX: [number, ...number[]][] = [
  //      wind leaves water birds forest crick insect owl torch
  [3.8, /**/ 0.45, 0.2, 0.55, 0, 0.35, 0.85, 0.7, 0.8, 1],
  [5.0, /**/ 0.4, 0.25, 0.6, 0.3, 0.45, 0.4, 0.35, 0.15, 0.8],
  [6.0, /**/ 0.45, 0.4, 0.65, 0.75, 0.4, 0.08, 0.1, 0, 0.45],
  [7.5, /**/ 0.6, 0.65, 0.7, 1, 0.2, 0, 0, 0, 0.2],
  [12.0, /**/ 0.75, 0.8, 0.7, 0.85, 0.15, 0, 0, 0, 0.15],
  [16.0, /**/ 0.7, 0.75, 0.7, 0.7, 0.3, 0, 0.05, 0, 0.2],
  [18.0, /**/ 0.45, 0.45, 0.65, 0.3, 0.85, 0.12, 0.2, 0, 0.55],
  [19.4, /**/ 0.4, 0.3, 0.6, 0.05, 0.75, 0.6, 0.5, 0.2, 0.9],
  [20.8, /**/ 0.45, 0.2, 0.55, 0, 0.35, 1, 0.75, 1, 1],
];

/** Pure function of time — the crossfade is defined entirely here. */
export function ambienceMix(hour: number, out = {} as AmbienceMix): AmbienceMix {
  let i = MIX.length - 1;
  for (let k = 0; k < MIX.length; k++) if (hour >= MIX[k][0]) i = k;
  if (hour < MIX[0][0]) i = MIX.length - 1;
  const a = MIX[i];
  const b = MIX[(i + 1) % MIX.length];
  const span = (b[0] - a[0] + 24) % 24;
  const t = clamp(((hour - a[0] + 24) % 24) / span, 0, 1);
  CHANNELS.forEach((c, n) => (out[c] = a[n + 1] + (b[n + 1] - a[n + 1]) * t));
  return out;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Living soundscape: a few wandering noise beds plus randomly timed creature calls. */
export class AmbientAudio {
  readonly white: AudioBuffer;
  private bus = {} as Record<keyof AmbienceMix, GainNode>;
  private mix = {} as AmbienceMix;
  private nextFade = 0;
  private distant: AudioNode;
  private beds: { gain: AudioParam; freq: AudioParam; level: [number, number]; range: [number, number]; every: [number, number]; next: number }[] = [];
  private timers = { bird: 1.2, dove: 6, owl: 5, rustle: 2, lap: 1, pop: 0.2 };
  private crickets = Array.from({ length: 5 }, (_, i) => ({
    pitch: 3900 + i * 210 + rand(-60, 60),
    pan: -0.85 + i * 0.42,
    level: rand(0.02, 0.045),
    period: rand(0.55, 1.05),
    next: rand(0, 1),
    rest: 0,
  }));

  constructor(private ctx: BaseAudioContext, out: AudioNode) {
    this.white = noiseBuffer(ctx, "white", 5);
    const pink = noiseBuffer(ctx, "pink", 11);
    const brown = noiseBuffer(ctx, "brown", 13);

    for (const c of CHANNELS) {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(out);
      this.bus[c] = g;
    }

    const reverb = ctx.createConvolver();
    reverb.buffer = forestImpulse(ctx);
    const wet = ctx.createGain();
    wet.gain.value = 0.9;
    reverb.connect(wet).connect(out);
    this.distant = reverb;
    this.bus.birds.connect(this.send(0.35));
    this.bus.owl.connect(this.send(1.1));
    this.bus.forest.connect(this.send(0.7));

    // each bed's loudness and colour wander independently, so the loops never announce themselves
    this.bed(pink, "wind", "lowpass", 0.6, [0.12, 0.42], [260, 760], [3, 7]);
    this.bed(brown, "wind", "lowpass", 0.5, [0.15, 0.4], [120, 260], [4, 9]);
    this.bed(this.white, "leaves", "bandpass", 0.5, [0.008, 0.05], [2600, 4800], [1.4, 4]);
    this.bed(pink, "water", "bandpass", 1.1, [0.05, 0.13], [420, 900], [0.8, 2.4]);
    this.bed(brown, "forest", "bandpass", 0.7, [0.15, 0.35], [240, 420], [4, 8]);
    this.bed(this.white, "insects", "bandpass", 16, [0.012, 0.045], [5200, 6100], [2, 5]);
    this.bed(this.white, "torch", "bandpass", 0.8, [0.006, 0.018], [500, 1100], [0.3, 0.9]);
  }

  private send(level: number) {
    const g = this.ctx.createGain();
    g.gain.value = level;
    g.connect(this.distant);
    return g;
  }

  private bed(buffer: AudioBuffer, channel: keyof AmbienceMix, type: BiquadFilterType, q: number, level: [number, number], range: [number, number], every: [number, number]) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.value = (range[0] + range[1]) / 2;
    const gain = this.ctx.createGain();
    gain.gain.value = level[0];
    src.connect(filter).connect(gain).connect(this.bus[channel]);
    src.start(0, Math.random() * buffer.duration);
    this.beds.push({ gain: gain.gain, freq: filter.frequency, level, range, every, next: 0 });
  }

  /**
   * @param torchPresence 0–1, how close the view is to the castle torches
   * @param immediate skip the fade (used by offline tests)
   */
  update(dt: number, hour: number, torchPresence: number, immediate = false, wildlifeScale = 1) {
    const { ctx, bus } = this;
    const now = ctx.currentTime;
    const m = ambienceMix(hour, this.mix);
    m.torch *= torchPresence;
    m.birds *= wildlifeScale;
    m.crickets *= wildlifeScale;
    m.insects *= wildlifeScale;
    m.owl *= wildlifeScale;
    // The gain envelopes run on the audio clock, independent of display FPS.
    if (immediate || now >= this.nextFade) {
      this.nextFade = now + 0.1;
      for (const c of CHANNELS) {
        if (immediate) bus[c].gain.value = m[c];
        else bus[c].gain.setTargetAtTime(m[c], now, 0.58);
      }
    }

    for (const b of this.beds) {
      b.next -= dt;
      if (b.next > 0) continue;
      b.next = rand(b.every[0], b.every[1]);
      b.gain.setTargetAtTime(rand(b.level[0], b.level[1]), now, b.next * 0.45);
      b.freq.setTargetAtTime(rand(b.range[0], b.range[1]), now, b.next * 0.5);
    }

    const T = this.timers;
    if ((T.bird -= dt) <= 0) {
      T.bird = rand(0.9, 4.2) / Math.max(0.12, m.birds);
      if (m.birds > 0.03) birdSong(ctx, bus.birds);
    }
    if ((T.dove -= dt) <= 0) {
      T.dove = rand(11, 26);
      if (m.forest > 0.4 && m.crickets < 0.7) dove(ctx, bus.forest);
    }
    if ((T.owl -= dt) <= 0) {
      T.owl = rand(16, 38);
      if (m.owl > 0.25) owl(ctx, bus.owl);
    }
    if ((T.rustle -= dt) <= 0) {
      T.rustle = rand(2.5, 8);
      grain(ctx, bus.leaves, this.white, { length: rand(0.6, 1.6), attack: rand(0.2, 0.5), level: rand(0.02, 0.06), freq: rand(2800, 5200), q: 0.6, type: "bandpass", pan: rand(-0.8, 0.8) });
    }
    if ((T.lap -= dt) <= 0) {
      T.lap = rand(0.7, 2.8);
      grain(ctx, bus.water, this.white, { length: rand(0.25, 0.7), attack: rand(0.06, 0.2), level: rand(0.02, 0.06), freq: rand(500, 1300), q: 2.2, type: "bandpass", pan: rand(-0.7, 0.7) });
    }
    if (m.torch > 0.05 && (T.pop -= dt) <= 0) {
      T.pop = Math.random() < 0.3 ? rand(0.02, 0.07) : rand(0.12, 0.8);
      grain(ctx, bus.torch, this.white, { length: rand(0.012, 0.04), attack: 0.002, level: rand(0.03, 0.14), freq: rand(1200, 4200), q: 1.5, type: "bandpass", pan: rand(-0.25, 0.25) });
    }
    if (m.crickets > 0.03)
      for (const c of this.crickets) {
        if ((c.next -= dt) > 0) continue;
        c.next = c.period * rand(0.94, 1.06);
        // each cricket falls silent now and then
        if (c.rest > 0) c.rest--;
        else {
          cricket(ctx, bus.crickets, c.pitch, c.pan, c.level);
          if (Math.random() < 0.07) c.rest = Math.floor(rand(3, 12));
        }
      }
  }
}
