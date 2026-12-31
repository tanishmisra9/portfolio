import { clamp, mix } from "./math";
import type { Bed, Made, Shot } from "./synth";

type Samples = Made["motor"];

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

/** Has the sounds made. Rejects when the page is left first. */
const synth = (sr: number, signal: AbortSignal) =>
  new Promise<Made>((done, stop) => {
    const worker = new Worker(new URL("./synth.ts", import.meta.url));
    const end = () => {
      worker.terminate();
      signal.removeEventListener("abort", left);
    };
    const left = () => {
      end();
      stop(signal.reason);
    };
    signal.addEventListener("abort", left);
    worker.onmessage = (e: MessageEvent<Made>) => {
      end();
      done(e.data);
    };
    worker.onerror = (e) => {
      end();
      stop(new Error(e.message));
    };
    worker.postMessage(sr);
  });

/** A stretch of recording as a loop: the end fades into the beginning, and it is brought to the level of the other beds. */
function seamless(x: Float32Array, sr: number): Samples {
  const n = Math.floor(sr * 0.5), length = x.length - n, o = new Float32Array(length);
  o.set(x.subarray(0, length));
  for (let i = 0; i < n; i++) o[i] = x[i] * Math.sqrt(i / n) + x[length + i] * Math.sqrt(1 - i / n);
  const rms = Math.sqrt(o.reduce((sum, v) => sum + v * v, 0) / length) || 1;
  return o.map((v) => (v * 0.05) / rms);
}

/** Builds everything into a context that a press has already started. Resolves when it can be played. */
export async function createSound(ac: AudioContext, signal: AbortSignal) {
  const sr = ac.sampleRate, made = await synth(sr, signal);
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
  const room = ac.createConvolver(), echo = ac.createBuffer(2, made.echo[0].length, sr);
  made.echo.forEach((x, channel) => echo.copyToChannel(x, channel));
  room.normalize = false;
  room.buffer = echo;
  room.connect(gain(0.22, out));

  const shots = new Map((Object.keys(made.shots) as Shot[]).map((k) => [k, { takes: made.shots[k].map(buffer), last: -1, at: -9 }]));
  const beds = new Map<Bed | "pour", { source: AudioBufferSourceNode; gain: GainNode; level: number }>();
  const lay = (name: Bed | "pour", x: Samples) => {
    const source = looped(x), g = gain(0, out);
    source.connect(g);
    source.start(0, Math.random());
    beds.set(name, { source, gain: g, level: 0 });
  };
  for (const k of Object.keys(made.beds) as Bed[]) lay(k, made.beds[k]);
  // The one recording: a drink being poured into a glass, which code could not make sound like one. It comes when it
  // comes; without it the coffee is quiet.
  fetch("/sfx/pour.mp3", { signal })
    .then((r) => r.arrayBuffer())
    .then((bytes) => ac.decodeAudioData(bytes))
    .then((b) => lay("pour", seamless(b.getChannelData(0), b.sampleRate)))
    .catch(() => {});
  const motor = looped(made.motor), drive = ac.createWaveShaper(), high = ac.createBiquadFilter(), dull = ac.createBiquadFilter(), volume = gain(0), pan = ac.createStereoPanner(), whine = ac.createOscillator(), whineGain = gain(0, volume);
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
  let running = 0, idling = false;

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
    bed(name: Bed | "pour", loud: number, rate = 1, ease = 0.09) {
      const b = beds.get(name), to = loud < 0.002 ? 0 : loud;
      if (!b || (!to && !b.level)) return;
      b.level = to;
      b.gain.gain.setTargetAtTime(to, ac.currentTime, ease);
      if (to) b.source.playbackRate.setTargetAtTime(rate, ac.currentTime, 0.08);
    },
    /** `revs` from 0 to 1, and how hard it pulls. `idle`: it has settled, and needs no more frames. */
    engine(loud: number, revs = 0, pull = 0, x = 0, idle = false) {
      const to = loud < 0.002 ? 0 : loud, t = ac.currentTime;
      if (!to && !running) return;
      running = to;
      idling = idle && to > 0;
      volume.gain.setTargetAtTime(to, t, 0.07);
      if (!to) return;
      motor.playbackRate.setTargetAtTime(mix(0.32, 1.95, revs), t, 0.05);
      dull.frequency.setTargetAtTime(420 + 5200 * pull * mix(0.5, 1, revs), t, 0.06);
      whine.frequency.setTargetAtTime(mix(1500, 5200, revs), t, 0.12);
      whineGain.gain.setTargetAtTime(0.012 * pull, t, 0.1);
      pan.pan.setTargetAtTime(clamp(x, -1, 1) * 0.6, t, 0.08);
    },
    /** Whether anything that lasts can be heard. */
    get sounding() {
      return (running > 0 && !idling) || [...beds.values()].some((b) => b.level > 0);
    },
    /** Everything that lasts dies away, but an engine that has settled to idle goes on. */
    hush() {
      for (const k of beds.keys()) me.bed(k, 0, 1, 0.15);
      if (!idling) me.engine(0);
    },
  };
  return me;
}
export type Sound = Awaited<ReturnType<typeof createSound>>;
