import { clamp, mix, TAU } from "./math";

/**
 * Every sound of the home page, made in code when sound is first turned on: no recordings, no downloads. SHOTS are single
 * sounds (several takes each, so no two in a row are the same), BEDS are loops whose volume and speed follow the scroll,
 * and the engine is its own small instrument. `hear.ts` decides what plays and when.
 */
type Samples = Float32Array<ArrayBuffer>;
type Curve = number | ((t: number) => number);
const at = (c: Curve, t: number) => (typeof c === "function" ? c(t) : c);

let seed = 7;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const noiseValue = () => random() * 2 - 1;
const between = (a: number, b: number) => a + (b - a) * random();
const silence = (sr: number, seconds: number) => new Float32Array(Math.ceil(sr * seconds));

/** Resonant band-pass. */
const band = (x: Samples, sr: number, f: Curve, q: number) => {
  const o = new Float32Array(x.length);
  let a = 0, b = 0;
  for (let i = 0; i < x.length; i++) {
    const k = 2 * Math.sin((Math.PI * Math.min(at(f, i / sr), sr * 0.16)) / sr);
    a += k * b;
    b += k * (x[i] - a - b / q);
    o[i] = b;
  }
  return o;
};
/** One-pole low-pass. */
const low = (x: Samples, sr: number, f: Curve) => {
  const o = new Float32Array(x.length);
  let y = 0;
  for (let i = 0; i < x.length; i++) {
    y += (x[i] - y) * (1 - Math.exp((-TAU * at(f, i / sr)) / sr));
    o[i] = y;
  }
  return o;
};
const noise = (sr: number, seconds: number) => silence(sr, seconds).map(noiseValue);
const shape = (x: Samples, sr: number, f: (t: number) => number) => {
  for (let i = 0; i < x.length; i++) x[i] *= f(i / sr);
  return x;
};
const add = (a: Samples, b: Samples, gain = 1, from = 0) => {
  for (let i = 0; i < b.length && i + from < a.length; i++) a[i + from] += b[i] * gain;
  return a;
};
const loudest = (x: Samples) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const scale = (x: Samples, k: number) => {
  for (let i = 0; i < x.length; i++) x[i] *= k;
  return x;
};
/** To a peak of `p`, with no click at either end. */
const peak = (x: Samples, p: number) => {
  scale(x, p / (loudest(x) || 1));
  const n = Math.min(200, x.length >> 2);
  for (let i = 0; i < n; i++) {
    x[x.length - 1 - i] *= i / n;
    if (i < 24) x[i] *= i / 24;
  }
  return x;
};
const level = (x: Samples, p: number) => scale(x, p / (Math.sqrt(x.reduce((m, v) => m + v * v, 0) / x.length) || 1));

type Mode = [pitch: number, loudness: number, decay: number];
/** Struck things ring at their own set of pitches, the high ones dying first. */
const struck = (o: Samples, sr: number, modes: Mode[], from = 0) => {
  for (const [f, a, d] of modes) {
    const p = random() * TAU;
    for (let i = Math.floor(from * sr); i < o.length; i++) {
      const t = i / sr - from;
      if (t > d * 7) break;
      o[i] += a * Math.exp(-t / d) * Math.sin(TAU * f * t + p * 0.15) * Math.min(1, t * 3000);
    }
  }
  return o;
};
/** A bubble: a short note that slides up as it closes. */
const bubble = (o: Samples, sr: number, from: number, f: number, a: number, d: number, rise: number) => {
  const start = Math.floor(from * sr), n = Math.floor(d * 7 * sr);
  let phase = 0;
  for (let i = 0; i < n && start + i < o.length; i++) {
    const t = i / sr;
    phase += (TAU * f * (1 + (rise * t) / d)) / sr;
    o[start + i] += a * Math.exp(-t / d) * Math.min(1, t * 900) * Math.sin(phase);
  }
  return o;
};
/** Turns a long take into a loop: the end fades into the beginning. */
const loop = (x: Samples, sr: number, seconds = 0.4) => {
  const n = Math.floor(seconds * sr), length = x.length - n, o = x.slice(0, length);
  for (let i = 0; i < n; i++) o[i] = x[i] * Math.sqrt(i / n) + x[length + i] * Math.sqrt(1 - i / n);
  return o;
};
const takes = (n: number, make: (sr: number, i: number) => Samples) => (sr: number) => Array.from({ length: n }, (_, i) => make(sr, i));
const chime = (sr: number, notes: number[], d: number, gap: number) => {
  const o = silence(sr, notes.length * gap + d * 5);
  notes.forEach((f, i) => struck(o, sr, [[f, 1, d], [f * 2.004, 0.22, d * 0.5], [f * 3.01, 0.07, d * 0.25]], i * gap));
  return o;
};

const SHOTS = {
  /** Thick liquid closing on itself. */
  blup: takes(3, (sr, i) => {
    const o = silence(sr, 0.75);
    bubble(o, sr, 0, 88 + i * 9, 1, 0.075, 0.7);
    bubble(o, sr, 0.07 + i * 0.01, 150 + i * 14, 0.45, 0.045, 0.9);
    bubble(o, sr, 0.17, 240 + i * 20, 0.16, 0.028, 1.2);
    return peak(low(o, sr, 900), 0.8);
  }),
  drop: takes(2, (sr, i) => {
    const o = silence(sr, 0.5);
    bubble(o, sr, 0, 330 + i * 40, 1, 0.04, 1.3);
    bubble(o, sr, 0.09, 520 + i * 30, 0.35, 0.03, 1.5);
    return peak(o, 0.6);
  }),
  /** A figure arriving: a felt mallet on a low bar, no click at the front. */
  count: takes(1, (sr) => {
    const o = silence(sr, 0.7);
    for (const [f, a, d] of [[440, 1, 0.1], [293.7, 0.3, 0.09], [880, 0.12, 0.045]]) for (let i = 0; i < o.length; i++) {
      const t = i / sr;
      o[i] += a * Math.sin(TAU * f * t) * (1 - Math.exp(-t / 0.005)) * Math.exp(-t / d);
    }
    return peak(low(o, sr, 1800), 0.55);
  }),
  thud: takes(2, (sr, i) => {
    const o = silence(sr, 0.6);
    struck(o, sr, [[74 + i * 3, 1, 0.12], [148, 0.6, 0.08], [262, 0.3, 0.05]]);
    add(o, shape(low(noise(sr, 0.2), sr, 420), sr, (t) => Math.exp(-t / 0.03)), 1.2);
    return peak(o, 0.8);
  }),
  /** Ice on ice: a dull knock with a short glassy top. */
  ice: takes(8, (sr, i) => {
    const o = silence(sr, 0.5), k = 0.82 + i * 0.05;
    const modes: Mode[] = [[410, 0.55, 0.016], [930, 0.8, 0.03], [1510, 0.62, 0.034], [2390, 0.5, 0.028], [3340, 0.34, 0.022], [4720, 0.2, 0.016], [6350, 0.1, 0.011]];
    struck(o, sr, modes.map(([f, a, d]): Mode => [f * k * between(0.94, 1.06), a * between(0.6, 1.1), d * between(0.8, 1.4)]));
    add(o, shape(band(noise(sr, 0.03), sr, 3600, 0.8), sr, (t) => Math.exp(-t / 0.0018)), 0.8);
    if (i % 3 === 1) add(o, o.slice(), 0.22, Math.floor(sr * between(0.035, 0.06)));
    return peak(o, 0.7);
  }),
  /** The wick catching, and the flame going out. */
  light: takes(1, (sr) => {
    const o = silence(sr, 1.3);
    add(o, shape(low(noise(sr, 1.2), sr, (t) => 240 + 1500 * Math.exp(-(((t - 0.16) / 0.12) ** 2))), sr, (t) => Math.min(1, t / 0.09) * Math.exp(-Math.max(0, t - 0.12) / 0.2)), 1);
    add(o, shape(band(noise(sr, 0.4), sr, 2600, 0.7), sr, (t) => Math.min(1, t / 0.03) * Math.exp(-t / 0.07)), 0.25);
    return peak(o, 0.7);
  }),
  puff: takes(1, (sr) => peak(shape(band(noise(sr, 0.7), sr, (t) => 900 - 620 * clamp(t / 0.4), 0.7), sr, (t) => Math.min(1, t / 0.03) * Math.exp(-t / 0.11)), 0.6)),
  /** The car screen: soft tones, all from one chord. */
  press: takes(3, (sr, i) => peak(add(chime(sr, [[587.3], [659.3], [880]][i], 0.075, 0.1), shape(low(noise(sr, 0.02), sr, 1800), sr, (t) => Math.exp(-t / 0.003)), 0.6), 0.55)),
  fail: takes(1, (sr) => peak(low(chime(sr, [293.7, 277.2], 0.07, 0.12), sr, 1500), 0.5)),
  pass: takes(1, (sr) => peak(chime(sr, [587.3, 880], 0.12, 0.1), 0.5)),
  /** A keycap bottoming out on a soft plate: mostly the body of the case, with the edge taken off. */
  key: takes(4, (sr, i) => {
    const o = silence(sr, 0.3), k = 0.97 + i * 0.02;
    struck(o, sr, [[176 * k, 0.8, 0.03], [312 * k, 1, 0.02], [505 * k, 0.5, 0.013], [790 * k, 0.2, 0.008]]);
    add(o, shape(low(noise(sr, 0.08), sr, 800), sr, (t) => (1 - Math.exp(-t / 0.0015)) * Math.exp(-t / 0.011)), 0.9);
    return peak(low(low(o, sr, 1500), sr, 2200), 0.75);
  }),
  /** A sheet of paper laid over another. */
  sheet: takes(4, (sr, i) => {
    const length = 0.62, x = noise(sr, length), a = band(x, sr, (t) => 700 + 1500 * Math.sin(Math.PI * clamp(t / length)) + i * 120, 0.6), g = low(noise(sr, length), sr, 38), m = loudest(g);
    for (let j = 0; j < a.length; j++) a[j] *= 0.55 + (0.45 * g[j]) / m;
    return peak(shape(a, sr, (t) => Math.sin(Math.PI * clamp(t / length)) ** 1.7), 0.5);
  }),
  /** A shutter: first curtain, second curtain, and the little spring after them. */
  shutter: takes(2, (sr, i) => {
    const o = silence(sr, 0.26);
    const curtain = (from: number, g: number, f: number) => {
      struck(o, sr, [[f * 0.5, 0.5 * g, 0.006], [f, 0.6 * g, 0.005], [f * 2.3, 0.35 * g, 0.004]], from);
      add(o, shape(band(noise(sr, 0.04), sr, f * 1.9, 0.8), sr, (t) => Math.exp(-t / 0.004)), 0.8 * g, Math.floor(from * sr));
    };
    curtain(0.002, 0.8, 1150);
    curtain(0.062 + i * 0.008, 1, 1420);
    add(o, shape(band(noise(sr, 0.1), sr, 2600, 2), sr, (t) => Math.exp(-t / 0.02)), 0.12, Math.floor(0.07 * sr));
    return peak(o, 0.6);
  }),
  bell: takes(1, (sr) => peak(chime(sr, [293.7, 440, 587.3], 0.75, 0.16), 0.5)),
};
export type Shot = keyof typeof SHOTS;

const BEDS = {
  goo: (sr: number) => {
    const o = silence(sr, 4.4);
    for (let t = 0; t < 4.2; t += between(0.03, 0.13)) bubble(o, sr, t, between(90, 300), between(0.2, 0.9), between(0.03, 0.07), between(0.3, 1));
    return level(loop(low(o, sr, 800), sr), 0.1);
  },
  rush: (sr: number) => {
    const x = noise(sr, 3.4), o = low(x, sr, 300);
    return level(loop(add(o, band(x, sr, 520, 0.6), 0.18), sr), 0.1);
  },
  /** Pouring over ice: hundreds of small bubbles over a low body. */
  pour: (sr: number) => {
    const o = silence(sr, 3.8);
    for (let t = 0; t < 3.7; t += between(0.002, 0.016)) {
      const f = 260 * 8 ** (random() ** 1.5);
      bubble(o, sr, t, f, between(0.1, 0.6) * (300 / f) ** 0.35, between(0.006, 0.02) * (700 / f) ** 0.3, between(0.1, 0.8));
    }
    return level(loop(add(o, low(noise(sr, 3.8), sr, 420), 0.5), sr), 0.1);
  },
  fizz: (sr: number) => {
    const o = silence(sr, 6.4);
    for (let t = 0.05; t < 6.2; t += between(0.05, 0.34)) bubble(o, sr, t, between(520, 1700), between(0.15, 0.8), between(0.008, 0.02), between(0.4, 1.4));
    return level(loop(o, sr), 0.05);
  },
  crackle: (sr: number) => {
    const o = silence(sr, 7.4);
    for (let t = 0.1; t < 7.2; t += -Math.log(random()) * 0.17) {
      const k = between(0.12, 1) ** 2;
      add(o, shape(band(noise(sr, 0.02), sr, between(1400, 4200), 1.2), sr, (q) => Math.exp(-q / 0.0016)), k, Math.floor(t * sr));
    }
    for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * 1.4) * 0.6;
    return level(loop(add(o, low(low(noise(sr, 7.4), sr, 160), sr, 160), 0.35), sr), 0.03);
  },
  /** Rubber: it grips and lets go hundreds of times a second, never quite evenly. */
  squeal: (sr: number) => {
    const length = 3.4, x = silence(sr, length), w = low(noise(sr, length), sr, 9), m = loudest(w);
    let a = 0, b = 0;
    for (let i = 0; i < x.length; i++) {
      const k = w[i] / m;
      a += (690 + 90 * k) / sr;
      b += (903 + 130 * k) / sr;
      x[i] = ((a % 1) * 2 - 1) * (0.55 + 0.45 * k) + ((b % 1) * 2 - 1) * 0.5 * (0.6 - 0.4 * k) + noiseValue() * 0.55;
    }
    const o = band(x, sr, 860, 2.6);
    add(o, band(x, sr, 1750, 2.2), 0.35);
    return level(loop(add(o, band(noise(sr, length), sr, 1300, 0.6), 0.5), sr), 0.1);
  },
};
export type Bed = keyof typeof BEDS;

/** One V6 at 300 firings a second: six cylinders that are never quite alike, played faster or slower for the revs. */
const firing = (sr: number) => {
  const rate = 300, cylinder = [1, 0.82, 0.95, 0.74, 1.05, 0.86], lag = [0, 0.06, -0.03, 0.05, -0.05, 0.02], n = 600, o = new Float32Array(Math.round((n / rate) * sr));
  for (let k = 0; k < n; k++) {
    const a = cylinder[k % 6] * between(0.9, 1.08), from = ((k + lag[k % 6] + noiseValue() * 0.012) / rate) * sr, w = (0.3 / rate) * sr, q = (0.42 / rate) * sr, whole = Math.floor(from);
    for (let i = 0; i < w * 5; i++) {
      const t = i - (from - whole);
      if (t > 0) o[(whole + i + o.length) % o.length] += a * (Math.exp(-t / w) - Math.exp(-t / (w * 0.22))) * (1 + 0.22 * noiseValue()) - (t < q ? 0.1 * a : 0);
    }
  }
  const mean = o.reduce((m, v) => m + v, 0) / o.length;
  return level(o.map((v) => v - mean), 0.2);
};

export interface Hit {
  gain: number;
  /** Speed, which is also pitch. */
  rate?: number;
  /** Where it is on the screen, -1 to 1. */
  x?: number;
  /** How much of the room it gets. */
  room?: number;
  /** Not again within this many seconds. */
  every?: number;
  /** Which take. Left out: any but the last one. */
  take?: number;
}

/** Builds everything into a context that a click has already started. Resolves when it can be played. */
export async function createSound(ac: AudioContext) {
  const sr = ac.sampleRate;
  const gain = (value: number, to?: AudioNode) => {
    const g = ac.createGain();
    g.gain.value = value;
    if (to) g.connect(to);
    return g;
  };
  const buffer = (x: Samples) => {
    const b = ac.createBuffer(1, x.length, sr);
    b.copyToChannel(x, 0);
    return b;
  };
  const looped = (x: Samples) => {
    const node = ac.createBufferSource();
    node.buffer = buffer(x);
    node.loop = true;
    return node;
  };
  const glue = ac.createDynamicsCompressor();
  glue.threshold.value = -16;
  glue.knee.value = 12;
  glue.ratio.value = 4;
  glue.attack.value = 0.004;
  glue.release.value = 0.18;
  glue.connect(ac.destination);
  const out = gain(0, glue);

  // One small room for everything, so it all belongs to the same place.
  const room = ac.createConvolver(), echo = ac.createBuffer(2, Math.floor(sr * 0.9), sr);
  for (const channel of [0, 1]) {
    const x = shape(low(noise(sr, 0.9), sr, (t) => 5200 * Math.exp(-t * 4) + 500), sr, (t) => Math.min(1, t / 0.004) * Math.exp(-t / 0.16));
    echo.copyToChannel(level(x, 0.03).subarray(0, echo.length), channel);
  }
  room.normalize = false;
  room.buffer = echo;
  room.connect(gain(0.22, out));

  // A little at a time, so the page never stalls.
  const breathe = () => new Promise<void>((done) => setTimeout(done));
  const shots = new Map<Shot, { takes: AudioBuffer[]; last: number; at: number }>();
  for (const k of Object.keys(SHOTS) as Shot[]) {
    await breathe();
    shots.set(k, { takes: SHOTS[k](sr).map(buffer), last: -1, at: -9 });
  }
  const beds = new Map<Bed, { source: AudioBufferSourceNode; gain: GainNode; level: number }>();
  for (const k of Object.keys(BEDS) as Bed[]) {
    await breathe();
    const source = looped(BEDS[k](sr)), g = gain(0, out);
    source.connect(g);
    source.start(0, Math.random());
    beds.set(k, { source, gain: g, level: 0 });
  }
  await breathe();
  const motor = looped(firing(sr)), drive = ac.createWaveShaper(), high = ac.createBiquadFilter(), dull = ac.createBiquadFilter(), volume = gain(0), pan = ac.createStereoPanner(), whine = ac.createOscillator(), whineGain = gain(0, volume);
  drive.curve = Float32Array.from({ length: 513 }, (_, i) => Math.tanh((i / 256 - 1) * 2.6));
  let node: AudioNode = motor.connect(drive);
  for (const [f, q, db] of [[240, 0.9, 5], [620, 1.4, 7], [1350, 1.6, 6], [2700, 1.8, 4]]) {
    const b = ac.createBiquadFilter();
    b.type = "peaking";
    b.frequency.value = f;
    b.Q.value = q;
    b.gain.value = db;
    node = node.connect(b);
  }
  high.type = "highpass";
  high.frequency.value = 70;
  dull.type = "lowpass";
  dull.Q.value = 0.4;
  dull.frequency.value = 900;
  node.connect(high).connect(dull).connect(volume);
  whine.type = "sine";
  whine.frequency.value = 2000;
  whine.connect(whineGain);
  volume.connect(pan);
  pan.connect(out);
  pan.connect(gain(0.5, room));
  motor.start();
  whine.start();
  let running = 0;

  const me = {
    /** All of it, in or out. */
    fade(on: boolean) {
      out.gain.setTargetAtTime(on ? 0.9 : 0, ac.currentTime, on ? 0.12 : 0.06);
    },
    hit(name: Shot, { gain: loud, rate = 1, x = 0, room: wet = 0.5, every = 0, take }: Hit) {
      const shot = shots.get(name)!, t = ac.currentTime, n = shot.takes.length;
      if (loud < 0.004 || (every && t - shot.at < every)) return;
      shot.at = t;
      let i = (take ?? Math.floor(Math.random() * n)) % n;
      if (take === undefined && n > 1 && i === shot.last) i = (i + 1) % n;
      shot.last = i;
      const source = ac.createBufferSource(), v = gain(loud), side = ac.createStereoPanner();
      source.buffer = shot.takes[i];
      source.playbackRate.value = rate * (1 + (Math.random() - 0.5) * 0.05);
      side.pan.value = clamp(x, -1, 1) * 0.7;
      source.connect(v).connect(side).connect(out);
      if (wet) v.connect(gain(wet, room));
      source.start(t);
    },
    bed(name: Bed, loud: number, rate = 1, ease = 0.09) {
      const b = beds.get(name)!, to = loud < 0.002 ? 0 : loud;
      if (!to && !b.level) return;
      b.level = to;
      b.gain.gain.setTargetAtTime(to, ac.currentTime, ease);
      if (to) b.source.playbackRate.setTargetAtTime(rate, ac.currentTime, 0.08);
    },
    /** `revs` from 0 to 1, and how hard it pulls. */
    engine(loud: number, revs = 0, pull = 0, x = 0) {
      const to = loud < 0.002 ? 0 : loud, t = ac.currentTime;
      if (!to && !running) return;
      running = to;
      volume.gain.setTargetAtTime(to, t, 0.07);
      if (!to) return;
      motor.playbackRate.setTargetAtTime(mix(0.32, 1.95, revs), t, 0.05);
      dull.frequency.setTargetAtTime(420 + 5200 * pull * mix(0.5, 1, revs), t, 0.06);
      whine.frequency.setTargetAtTime(mix(1500, 5200, revs), t, 0.12);
      whineGain.gain.setTargetAtTime(0.012 * pull, t, 0.1);
      pan.pan.setTargetAtTime(clamp(x, -1, 1) * 0.6, t, 0.08);
    },
    /** Everything that lasts dies away. */
    hush() {
      for (const k of beds.keys()) me.bed(k, 0, 1, 0.15);
      me.engine(0);
    },
  };
  return me;
}
export type Sound = Awaited<ReturnType<typeof createSound>>;
