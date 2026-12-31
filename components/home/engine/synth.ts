import { GLIDE } from "@/lib/glide";
import { TAU } from "./math";

/**
 * Every sound of the home page but one, made in code after the first click, tap or key press. The exception is the coffee being
 * poured, a recording that `sound.ts` fetches. SHOTS are
 * single sounds (several takes each, so no two in a row are the same), BEDS are loops whose volume and speed follow the
 * scroll, and the engine is its own small instrument. This runs in a worker: on a slow phone it takes long enough to be
 * felt in the scroll. `sound.ts` plays them, `hear.ts` decides what plays and when.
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
  /** A pulse sent through the names: a low note that sags as it goes, over in a third of a second. */
  pulse: takes(2, (sr, i) => {
    const o = silence(sr, 0.38);
    let phase = 0;
    for (let j = 0; j < o.length; j++) {
      const t = j / sr;
      phase += (TAU * (92 + 70 * Math.exp(-t / 0.06) + i * 6)) / sr;
      o[j] = (Math.sin(phase) + 0.22 * Math.sin(2 * phase)) * (1 - Math.exp(-t / 0.006)) * Math.exp(-t / 0.085);
    }
    return peak(o, 0.6);
  }),
  /** The page gliding up: air that opens and closes again over two notes a fifth apart, with nothing sharp in it. */
  glide: takes(1, (sr) => {
    const swell = (t: number) => Math.sin(Math.PI * Math.min(1, t / GLIDE) ** 0.8) ** 2, o = silence(sr, GLIDE), air = noise(sr, GLIDE);
    let a = 0, b = 0;
    for (let i = 0; i < o.length; i++) {
      const rise = 1 + 0.5 * (i / o.length);
      a += (TAU * 110 * rise) / sr;
      b += (TAU * 165 * rise) / sr;
      o[i] = 0.2 * Math.sin(a) + 0.12 * Math.sin(b);
    }
    const open = (t: number) => 160 + 700 * swell(t);
    add(o, low(low(air, sr, open), sr, open), 2.2);
    return peak(shape(o, sr, swell), 0.6);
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
  /** A cube landing in a glass: the bright tick of the ice, and the glass ringing after it, the same glass every time. */
  ice: takes(8, (sr, i) => {
    const o = silence(sr, 0.9), glass: Mode[] = [[1180, 0.5, 0.11], [2710, 1, 0.085], [4430, 0.55, 0.05], [6480, 0.22, 0.03]];
    // Most land once, some skip and land again, a little softer.
    const lands = i % 4 === 1 ? [[0, 1], [between(0.045, 0.075), 0.45]] : i % 4 === 3 ? [[0, 1], [between(0.03, 0.05), 0.55], [between(0.085, 0.12), 0.22]] : [[0, 1]];
    for (const [at, k] of lands) {
      struck(o, sr, glass.map(([f, a, d]): Mode => [f * between(0.995, 1.005), k * a * between(0.45, 1), d * between(0.7, 1.2)]), at);
      // The ice itself does not ring: a tick, at its own pitch.
      struck(o, sr, [[between(3200, 5200), k * between(0.5, 0.9), 0.004]], at);
      add(o, shape(band(noise(sr, 0.012), sr, between(4200, 7500), 0.8), sr, (t) => Math.exp(-t / 0.0011)), 0.7 * k, Math.floor(at * sr));
    }
    return peak(o, 0.65);
  }),
  /** A match: the head scraping along the box, grain by grain, then the small soft flare as the wick takes. */
  light: takes(1, (sr) => {
    const o = silence(sr, 1.2);
    for (let t = 0.008; t < 0.14; t += between(0.002, 0.007)) {
      const k = Math.sin((Math.PI * t) / 0.15) * between(0.25, 1);
      add(o, shape(band(noise(sr, 0.012), sr, between(2600, 6800), 0.9), sr, (q) => Math.exp(-q / 0.0018)), 0.75 * k, Math.floor(t * sr));
    }
    add(o, shape(low(noise(sr, 1), sr, (t) => 420 + 1700 * Math.exp(-t / 0.08)), sr, (t) => (1 - Math.exp(-t / 0.022)) * Math.exp(-t / 0.17)), 0.9, Math.floor(0.125 * sr));
    add(o, shape(band(noise(sr, 0.5), sr, 5200, 0.6), sr, (t) => (1 - Math.exp(-t / 0.01)) * Math.exp(-t / 0.11)), 0.22, Math.floor(0.12 * sr));
    for (const [at, k] of [[0.31, 0.3], [0.47, 0.18]]) add(o, shape(band(noise(sr, 0.015), sr, between(1800, 3600), 1.2), sr, (q) => Math.exp(-q / 0.0015)), k, Math.floor(at * sr));
    return peak(o, 0.65);
  }),
  /** A click or tap on the page: a small dry touch. */
  tap: takes(3, (sr, i) => {
    const o = silence(sr, 0.09), k = 0.94 + i * 0.06;
    struck(o, sr, [[620 * k, 1, 0.008], [1480 * k, 0.45, 0.005]]);
    add(o, shape(low(noise(sr, 0.02), sr, 2400), sr, (t) => Math.exp(-t / 0.0022)), 0.6);
    return peak(o, 0.45);
  }),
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
  crackle: (sr: number) => {
    const o = silence(sr, 7.4);
    for (let t = 0.1; t < 7.2; t += -Math.log(random()) * 0.6) {
      const k = between(0.12, 1) ** 2;
      add(o, shape(band(noise(sr, 0.02), sr, between(1400, 4200), 1.2), sr, (q) => Math.exp(-q / 0.0016)), k, Math.floor(t * sr));
    }
    for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * 1.4) * 0.6;
    return level(loop(add(o, low(low(noise(sr, 7.4), sr, 160), sr, 160), 2.5), sr), 0.018);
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

export interface Made {
  shots: Record<Shot, Samples[]>;
  beds: Record<Bed, Samples>;
  motor: Samples;
  /** The room, left and right. */
  echo: Samples[];
}

onmessage = ({ data: sr }: MessageEvent<number>) => {
  const each = <K extends string, T>(from: Record<K, (sr: number) => T>) => Object.fromEntries(Object.entries<(sr: number) => T>(from).map(([k, make]) => [k, make(sr)])) as Record<K, T>;
  const echo = [0, 1].map(() => level(shape(low(noise(sr, 0.9), sr, (t) => 5200 * Math.exp(-t * 4) + 500), sr, (t) => Math.min(1, t / 0.004) * Math.exp(-t / 0.16)), 0.03));
  postMessage({ shots: each(SHOTS), beds: each(BEDS), motor: firing(sr), echo } satisfies Made);
};
