/**
 * Original procedural sounds. Each call schedules a short, randomised one-shot,
 * so no two birds, crickets or footsteps are ever identical. No audio files needed.
 */
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Wires a node chain through a stereo position into `out`, and frees it when the source ends. */
function place(ctx: BaseAudioContext, source: AudioScheduledSourceNode, last: AudioNode, out: AudioNode, pan: number, chain: AudioNode[] = []) {
  const panner = ctx.createStereoPanner();
  panner.pan.value = Math.max(-1, Math.min(1, pan));
  last.connect(panner).connect(out);
  source.onended = () => {
    panner.disconnect();
    source.disconnect();
    chain.forEach((n) => n.disconnect());
  };
}

export type NoiseColour = "white" | "pink" | "brown";

/** Long noise buffer whose ends are crossfaded so the loop point is inaudible. */
export function noiseBuffer(ctx: BaseAudioContext, colour: NoiseColour, seconds: number) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const fade = Math.floor(ctx.sampleRate * 0.5);
  const raw = new Float32Array(n + fade);
  let b0 = 0, b1 = 0, b2 = 0, brown = 0;
  for (let i = 0; i < raw.length; i++) {
    const w = Math.random() * 2 - 1;
    if (colour === "white") raw[i] = w * 0.5;
    else if (colour === "pink") {
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      raw[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16;
    } else {
      brown = (brown + 0.02 * w) / 1.02;
      raw[i] = brown * 3;
    }
  }
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  data.set(raw.subarray(0, n));
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    data[i] = raw[i] * Math.sqrt(t) + raw[n + i] * Math.sqrt(1 - t);
  }
  return buffer;
}

/** Soft outdoor tail used for anything that should feel far away. */
export function forestImpulse(ctx: BaseAudioContext) {
  const n = Math.floor(ctx.sampleRate * 2.2);
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buffer.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      low += ((Math.random() * 2 - 1) - low) * (0.5 - t * 0.4);
      d[i] = low * Math.pow(1 - t, 3.2) * 0.5;
    }
  }
  return buffer;
}

export function tone(ctx: BaseAudioContext, out: AudioNode, at: number, length: number, level: number, pan: number, pitch: [number, number][], type: OscillatorType = "sine") {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(pitch[0][1], at);
  for (const [t, f] of pitch) osc.frequency.linearRampToValueAtTime(f, at + t * length);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + Math.min(0.02, length * 0.25));
  gain.gain.linearRampToValueAtTime(level * 0.7, at + length * 0.6);
  gain.gain.linearRampToValueAtTime(0, at + length);
  osc.connect(gain);
  place(ctx, osc, gain, out, pan, [gain]);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

/** One phrase from a random species. */
export function birdSong(ctx: BaseAudioContext, out: AudioNode) {
  const pan = rand(-0.9, 0.9);
  const level = rand(0.03, 0.085);
  let t = ctx.currentTime + 0.02;
  const species = Math.floor(Math.random() * 5);
  if (species === 0) {
    // warbler: quick tumbling notes
    const base = rand(3000, 3900);
    const count = Math.floor(rand(5, 10));
    for (let i = 0; i < count; i++) {
      const f = base * rand(0.82, 1.2);
      const len = rand(0.05, 0.11);
      tone(ctx, out, t, len, level, pan, [[0, f * 1.15], [0.5, f * 0.92], [1, f]]);
      t += len + rand(0.015, 0.05);
    }
  } else if (species === 1) {
    // chickadee-like whistle: two or three long falling notes
    const f = rand(3100, 3700);
    for (const [ratio, len] of [[1, 0.34], [0.86, 0.36], [0.86, 0.3]].slice(0, Math.random() < 0.5 ? 2 : 3)) {
      tone(ctx, out, t, len, level * 0.8, pan, [[0, f * ratio * 1.01], [1, f * ratio * 0.99]]);
      t += len + 0.07;
    }
  } else if (species === 2) {
    // sparrow chirps
    const f = rand(3600, 4600);
    const count = Math.floor(rand(2, 5));
    for (let i = 0; i < count; i++) {
      tone(ctx, out, t, 0.075, level, pan, [[0, f * 0.8], [0.35, f * 1.18], [1, f * 0.75]]);
      t += rand(0.16, 0.34);
    }
  } else if (species === 3) {
    // trill that slowly slides
    const f = rand(2700, 3400);
    const count = Math.floor(rand(9, 16));
    for (let i = 0; i < count; i++) {
      tone(ctx, out, t, 0.04, level * (0.5 + i / count / 2), pan, [[0, f + i * 22], [1, f * 0.88 + i * 22]]);
      t += 0.062;
    }
  } else {
    // blackbird: mellow fluted phrase
    let f = rand(1700, 2200);
    const count = Math.floor(rand(3, 6));
    for (let i = 0; i < count; i++) {
      const next = f * [0.84, 1.12, 1.26, 0.94, 0.75][Math.floor(Math.random() * 5)];
      const len = rand(0.11, 0.26);
      tone(ctx, out, t, len, level * 0.95, pan, [[0, f], [0.4, next], [1, next * 0.98]]);
      f = Math.min(2900, Math.max(1500, next));
      t += len + rand(0.02, 0.08);
    }
  }
}

/** Wood pigeon, far off in the trees. */
export function dove(ctx: BaseAudioContext, out: AudioNode) {
  const pan = rand(-0.8, 0.8);
  const f = rand(400, 470);
  let t = ctx.currentTime + 0.02;
  for (const [len, gap, up] of [[0.24, 0.1, 1], [0.5, 0.14, 1.09], [0.34, 0.12, 1], [0.24, 0.1, 0.97], [0.28, 0, 0.95]]) {
    tone(ctx, out, t, len, 0.085, pan, [[0, f * up * 0.95], [0.3, f * up], [1, f * up * 0.96]]);
    t += len + gap;
  }
}

export function owl(ctx: BaseAudioContext, out: AudioNode) {
  const pan = rand(-0.9, 0.9);
  const f = rand(330, 385);
  const level = rand(0.1, 0.16);
  let t = ctx.currentTime + 0.02;
  const call = Math.random() < 0.5 ? [[0.42, 0.5], [0.16, 0.09], [0.16, 0.09], [0.72, 0]] : [[0.3, 0.24], [0.3, 0.42], [0.75, 0]];
  for (const [len, gap] of call) {
    tone(ctx, out, t, len, level, pan, [[0, f * 0.93], [0.25, f], [0.7, f * 0.985], [1, f * 0.9]]);
    t += len + gap;
  }
}

/** One cricket's chirp: a few soft pulses at its own fixed pitch. */
export function cricket(ctx: BaseAudioContext, out: AudioNode, pitch: number, pan: number, level: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = pitch * rand(0.995, 1.005);
  const t = ctx.currentTime + rand(0, 0.03);
  const pulses = Math.random() < 0.7 ? 3 : 4;
  gain.gain.setValueAtTime(0, t);
  for (let i = 0; i < pulses; i++) {
    const p = t + i * 0.043;
    gain.gain.setValueAtTime(0, p);
    gain.gain.linearRampToValueAtTime(level * (0.7 + i * 0.12), p + 0.011);
    gain.gain.linearRampToValueAtTime(0, p + 0.031);
  }
  osc.connect(gain);
  place(ctx, osc, gain, out, pan, [gain]);
  osc.start(t);
  osc.stop(t + pulses * 0.043 + 0.02);
}

/** Filtered noise grain: torch pops, leaf rustle, water laps and footfalls. */
export function grain(
  ctx: BaseAudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  o: { delay?: number; length: number; attack: number; level: number; freq: number; q: number; type: BiquadFilterType; pan: number },
) {
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  src.buffer = noise;
  filter.type = o.type;
  filter.frequency.value = o.freq;
  filter.Q.value = o.q;
  const t = ctx.currentTime + 0.005 + (o.delay ?? 0);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(o.level, t + o.attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + o.length);
  src.connect(filter).connect(gain);
  place(ctx, src, gain, out, o.pan, [filter, gain]);
  src.start(t, Math.random() * (noise.duration - o.length - 0.1));
  src.stop(t + o.length + 0.02);
}

/** Boot on grass: a soft heel thud plus a brush of blades. Running lands harder. */
export function footstep(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer, running: boolean, pan: number) {
  const v = rand(0.8, 1.15) * (running ? 1.5 : 1);
  grain(ctx, out, noise, { length: running ? 0.1 : 0.13, attack: 0.006, level: 0.34 * v, freq: rand(150, 210), q: 0.8, type: "lowpass", pan });
  grain(ctx, out, noise, { delay: 0.012, length: rand(0.09, 0.15), attack: 0.018, level: 0.05 * v, freq: rand(2100, 3300), q: 0.7, type: "bandpass", pan });
  // faint armour
  if (Math.random() < 0.5) grain(ctx, out, noise, { delay: 0.03, length: 0.05, attack: 0.003, level: 0.022 * v, freq: rand(5200, 6800), q: 9, type: "bandpass", pan });
}
