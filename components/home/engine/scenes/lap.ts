import { clamp, easeOut, mix, part, smooth, TAU } from "../math";
import { LAP } from "../lap";
import { createLines } from "../reveal";
import type { Stage } from "../stage";
import { F, STORY_AT, WALL } from "../timeline";
import { createFigure } from "./telogify";

const N = LAP.length / 4;
const at = (i: number, k: number) => LAP[(((i % N) + N) % N) * 4 + k];
/** How fast it is at each point, 0 to 1. */
const fast = Array.from({ length: N + 1 }, (_, i) => clamp(((at(i, 2) + at(i, 3)) / 2 - 75) / 230));
/** Where it is slowest before it gets faster again: the corners. */
const CORNERS = fast.slice(0, N).flatMap((v, i) => (v < 0.95 && Array.from({ length: 7 }, (_, j) => fast[(i + j - 3 + N) % N]).every((o, j) => (j < 3 ? o > v : o >= v)) ? [i] : []));
/** The three that are written up, well apart. */
const PICKED = [0.17, 0.5, 0.86].map((q) => Math.round(q * N));
/** When each of two cars gets to each point, in parts of a lap. */
const clock = [2, 3].map((k) => {
  const out = [0];
  for (let i = 0; i < N; i++) out.push(out[i] + 1 / at(i, k));
  return out.map((v) => v / out[N]);
});
/** Slow is deep orange, fast nearly white. */
const color = (v: number) => `${Math.round(mix(226, 255, v ** 0.5))},${Math.round(mix(58, 238, v ** 1.3))},${Math.round(mix(28, 196, v ** 2.4))}`;
const SHADES = Array.from({ length: 21 }, (_, i) => color(i / 20));
const shade = (i: number) => SHADES[Math.round(fast[i] * 20)];

/**
 * How Telogify works, on the floor the car just left. The floor tips back and a lap is drawn on it, as tall as the cars are
 * fast. Then a figure a step: the many laps there are, the corners they are compared in, and the few things worth telling. At
 * the end it lies down and grows, and is the ground under what people said (telogify.ts).
 * Drawn flat on the canvas at the back, so it needs no 3D.
 */
export function createLap(s: Stage) {
  const sections = [...s.root.querySelectorAll<HTMLElement>("[data-lap]")], lines = sections.map((el) => createLines(s, el, undefined, 0.2));
  const figures = sections.map((el) => (el.querySelector("[data-digit]") ? createFigure(s, el) : null));
  const start = (i: number) => F.up[1] + WALL + STORY_AT.first + i * STORY_AT.step + (i && STORY_AT.room), end = (i: number) => start(i) + STORY_AT.stay;
  const last = lines.length - 1;
  return {
    figures: figures.filter((o) => o !== null),
    layout() {
      for (const l of lines) l.layout();
    },
    drawText(backwards: boolean) {
      lines.forEach((l, i) => {
        l.draw(start(i), end(i));
        figures[i]?.show(s.r > start(i) + 0.06 && s.r < end(i) + 1.2 ? 1 : 0, backwards);
      });
    },
    on: () => s.r > start(0) - 0.35 && s.r < F.up[1] + WALL + s.tl.season + 0.1,
    /** Returns whether something on it moves by itself. */
    draw(): boolean {
      const { back: c, r, W, H, wide, still, time } = s, t = (i: number, from: number, to: number) => (still ? Number(r >= start(i)) : smooth(part(r, start(i) + from, start(i) + to)));
      const tip = still ? 1 : t(0, -0.35, 0.75), close = F.up[1] + WALL + s.tl.season;
      // Down again and larger, as the ground under the quotes, and gone before the ice.
      const lie = smooth(part(r, end(last) + 0.02, end(last) + 0.8)), seen = mix(1, 0.2, smooth(part(r, end(last) - 0.3, end(last) + 0.2))) * (1 - part(r, close - 0.5, close + 0.05));
      if (seen <= 0) return false;
      const drift = Math.max(0, r - end(last)), cx = W * mix(wide ? 0.71 : 0.5, 0.52, lie), cy = H * (mix(wide ? 0.56 : 0.7, 0.5, lie) - 0.1 * drift * lie);
      const tilt = mix(0, 1.02, tip) * (1 - 0.55 * lie), turn = mix(0.55, -0.62, part(r, start(0) - 0.35, end(last) + 0.8)) - 0.14 * drift;
      const size = Math.min(W * (wide ? 0.56 : 0.94), H * (wide ? 0.98 : 0.6)) * mix(1.25, 1, tip) * mix(1, wide ? 2.1 : 2.6, lie);
      const [ct, st, ca, sa] = [Math.cos(tilt), Math.sin(tilt), Math.cos(turn), Math.sin(turn)];
      const place = (x0: number, y0: number, z: number): [number, number, number] => {
        const x = (x0 * ca - y0 * sa) / 1000, y = (x0 * sa + y0 * ca) / 1000, near = 2.6 / (2.6 + y * st - z * ct);
        return [cx + x * size * near, cy - (y * ct + z * st) * size * near, near];
      };
      const drawn = still ? N : Math.round(easeOut(part(r, start(0) - 0.3, start(0) + 0.7)) * N);
      const many = t(1, 0, 0.4) * (1 - t(2, -0.1, 0.25)), corners = t(2, 0, 0.5) * (1 - t(3, -0.1, 0.2)), picked = t(3, 0, 0.45) * (1 - lie);
      // While something is pointed at, the rest steps back.
      const quiet = mix(1, 0.34, Math.max(corners, picked)), tall = (still ? 1 : t(0, 0.2, 0.9)) * 0.17 * (1 - 0.7 * lie);
      const base = Array.from({ length: N + 1 }, (_, i) => place(at(i, 0), at(i, 1), 0)), top = Array.from({ length: N + 1 }, (_, i) => place(at(i, 0), at(i, 1), 0.006 + fast[i] * tall));
      const trace = (points: [number, number, number][], to = drawn, step = 1) => {
        c.beginPath();
        for (let i = 0; i <= to; i += step) c.lineTo(points[i][0], points[i][1]);
      };
      c.save();
      c.globalAlpha = seen;
      c.lineCap = c.lineJoin = "round";

      // The track itself: its shadow, the asphalt between two painted edges, and the line it starts from.
      trace(base);
      for (const [width, ink] of [[0.05, "rgba(20,0,2,0.16)"], [0.034, "rgba(20,0,2,0.28)"], [0.023, "rgba(255,214,196,0.5)"], [0.0195, "rgb(44,6,8)"]] as const) {
        c.strokeStyle = ink;
        c.lineWidth = size * width;
        c.stroke();
      }
      const [lx, ly] = [at(3, 0) - at(-3, 0), at(3, 1) - at(-3, 1)], long = Math.hypot(lx, ly) / 17, a = place(at(0, 0) - ly / long, at(0, 1) + lx / long, 0), b = place(at(0, 0) + ly / long, at(0, 1) - lx / long, 0);
      c.strokeStyle = "#fff";
      c.lineWidth = size * 0.005;
      c.beginPath();
      c.moveTo(a[0], a[1]);
      c.lineTo(b[0], b[1]);
      c.stroke();

      // All the other laps: the same way round, never quite the same.
      if (many > 0.01) for (let n = 0; n < 16; n++) {
        const off = ((n % 2 ? 1 : -1) * (Math.floor(n / 2) + 1)) / 8, lift = 0.03 + 0.016 * n;
        trace(Array.from({ length: N + 1 }, (_, i) => {
          const wave = 1 + many * (0.05 * off + 0.012 * Math.sin((i / N) * TAU * (2 + (n % 3)) + n));
          return place(at(i, 0) * wave, at(i, 1) * wave, 0.006 + fast[i] * tall * mix(1, 0.72 + 0.05 * (n % 9), many) + lift * many);
        }), drawn - (drawn % 2), 2);
        c.strokeStyle = `rgba(${SHADES[8 + (n % 12)]},${(0.5 * many * (1 - Math.abs(off) * 0.5)).toFixed(3)})`;
        c.lineWidth = Math.max(0.7, size * 0.0016);
        c.stroke();
      }

      // A wall as tall as the speed, the far side first, with a line at each third of the way up.
      const order = Array.from({ length: drawn }, (_, i) => i).sort((p, q) => base[p][2] - base[q][2]);
      for (const i of order) {
        const j = i + 1, [p, q, v, w] = [base[i], base[j], top[j], top[i]];
        c.fillStyle = c.strokeStyle = `rgba(${shade(i)},${(0.2 * quiet).toFixed(3)})`;
        c.beginPath();
        c.moveTo(p[0], p[1]);
        c.lineTo(q[0], q[1]);
        c.lineTo(v[0], v[1]);
        c.lineTo(w[0], w[1]);
        c.fill();
        c.lineWidth = Math.max(0.6, size * 0.0011);
        c.beginPath();
        for (const k of [1 / 3, 2 / 3]) {
          c.moveTo(mix(p[0], w[0], k), mix(p[1], w[1], k));
          c.lineTo(mix(q[0], v[0], k), mix(q[1], v[1], k));
        }
        if (i % 3 === 0) {
          c.moveTo(p[0], p[1]);
          c.lineTo(w[0], w[1]);
        }
        c.stroke();
      }
      // Its edge, in stretches of one color: pieces that overlap show as beads once it is half see-through.
      c.lineCap = "butt";
      for (let i = 0, j = 0; i < drawn; i = j) {
        c.strokeStyle = `rgba(${shade(i)},${quiet.toFixed(3)})`;
        c.lineWidth = size * 0.0062 * top[i][2];
        c.beginPath();
        c.moveTo(top[i][0], top[i][1]);
        for (j = i; j < drawn && shade(j) === shade(i) && j < i + 12; j++) c.lineTo(top[j + 1][0], top[j + 1][1]);
        c.stroke();
      }

      const spot = (x: number, y: number, R: number, ink: string, k: number) => {
        const g = c.createRadialGradient(x, y, 0, x, y, R);
        g.addColorStop(0, `rgba(255,255,255,${k})`);
        g.addColorStop(0.16, `rgba(${ink},${0.9 * k})`);
        g.addColorStop(1, `rgba(${ink},0)`);
        c.fillStyle = g;
        c.beginPath();
        c.arc(x, y, R, 0, TAU);
        c.fill();
      };
      /** A point on the lap, with a thread of light up from it. */
      const pin = (i: number, k: number, up: number, R: number) => {
        const p = base[i], q = place(at(i, 0), at(i, 1), fast[i] * tall + up * easeOut(k)), g = c.createLinearGradient(0, p[1], 0, q[1]);
        g.addColorStop(0, "rgba(255,226,180,0.15)");
        g.addColorStop(1, `rgba(255,240,214,${k})`);
        c.strokeStyle = g;
        c.lineWidth = Math.max(1, size * 0.0024);
        c.beginPath();
        c.moveTo(p[0], p[1]);
        c.lineTo(q[0], q[1]);
        c.stroke();
        spot(q[0], q[1], size * R * q[2], "255,206,130", k);
      };
      // One corner after the other, in the order they are driven.
      if (corners > 0.01) CORNERS.forEach((i, n) => pin(i, clamp(corners * 2.4 - (n / CORNERS.length) * 1.4), 0.055, 0.02));
      if (picked > 0.01) PICKED.forEach((i, n) => pin(i, clamp(picked * 1.8 - n * 0.4), 0.16, 0.05));

      // Two cars, each where it would be, with the light they leave behind.
      const lap = still ? 0.28 : (time / 15) % 1;
      if (drawn >= N) for (const k of [0, 1]) {
        const where = (v: number) => {
          const want = ((v % 1) + 1) % 1, i = Math.max(0, clock[k].findIndex((o) => o > want) - 1), f = (want - clock[k][i]) / (clock[k][i + 1] - clock[k][i]);
          return [mix(top[i][0], top[i + 1][0], f), mix(top[i][1], top[i + 1][1], f), top[i][2]];
        };
        const from = lap + k * 0.47;
        for (let n = 0; n < 16; n++) {
          const [p, q] = [where(from - n * 0.0045), where(from - (n + 1) * 0.0045)];
          c.strokeStyle = `rgba(255,250,236,${(0.85 * (1 - n / 16) ** 2).toFixed(3)})`;
          c.lineWidth = size * 0.011 * (1 - n / 20) * p[2];
          c.beginPath();
          c.moveTo(p[0], p[1]);
          c.lineTo(q[0], q[1]);
          c.stroke();
        }
        const [x, y, near] = where(from);
        spot(x, y, size * 0.032 * near, "255,222,170", 1);
      }

      // What is being looked at.
      const say = (still ? 1 : t(0, 0.55, 0.95)) * (1 - part(r, start(last) + 0.1, start(last) + 0.3));
      if (say > 0.01) {
        const px = Math.max(12, Math.min(W * 0.0115, H * 0.02));
        c.globalAlpha = say;
        c.textAlign = "center";
        c.font = `400 ${px.toFixed(1)}px ${s.sans}`;
        c.fillStyle = "rgba(255,236,226,0.92)";
        c.fillText("One lap of Silverstone. The higher, the faster.", cx, Math.min(H - px * 1.6, cy + size * (wide ? 0.42 : 0.44)));
      }
      c.restore();
      return !still;
    },
  };
}
export type LapScene = ReturnType<typeof createLap>;
