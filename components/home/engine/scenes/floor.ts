import { clamp, mix, part, seeded, smooth, TAU } from "../math";
import type { Pause } from "../gl";
import { sheet, type Ctx, type Stage } from "../stage";
import { F, WALL } from "../timeline";

/** The rubber repeats after this many screens. */
const TALL = 1.7;

/**
 * What Telogify lies on once the car has gone: the same red, as something real. Burgundy around the edges, a richer red where
 * the light falls, old rubber, a little grain, and broad reflections that slide over it at their own pace.
 * It comes out of the plain red the car leaves (gl/car.ts), so nothing cuts. Painted flat: it needs no 3D.
 */
export function createFloor(s: Stage) {
  let rubber: HTMLCanvasElement | null = null, grain: HTMLCanvasElement | null = null;

  /** Pairs of tire marks, each of many thin streaks that come and go. None crosses the edge of the picture, so it repeats unseen. */
  const marks = async (pause: Pause) => {
    let c!: Ctx;
    const canvas = sheet(s.W / 2, (s.H * TALL) / 2, (o) => (c = o)), { width: w, height: h } = canvas, size = Math.min(w, h);
    const rnd = (i: number) => seeded(i * 13 + 5);
    c.lineCap = "round";
    for (let m = 0; m < 3; m++) {
      const y0 = h * (0.05 + 0.31 * m), tall = h * mix(0.16, 0.3, rnd(m)), x0 = w * (0.08 + 0.84 * rnd(m + 9)), lean = w * mix(-0.3, 0.3, rnd(m + 20)), bend = w * mix(-0.12, 0.12, rnd(m + 30)), dark = mix(0.07, 0.16, rnd(m + 40));
      for (const side of [0, size * 0.15]) for (let n = 0; n < 15; n++) {
        const off = side + (n / 15) * size * 0.036, seed = m * 100 + side + n;
        c.lineWidth = mix(0.5, 1.9, rnd(seed));
        for (let i = 0; i < 44; i++) {
          const at = (k: number) => [x0 + off + lean * k + bend * Math.sin(Math.PI * k), y0 + tall * k] as const, k = i / 44;
          const wear = 0.35 + 0.65 * Math.abs(Math.sin(k * (5 + 9 * rnd(seed + 3)) + n));
          c.strokeStyle = `rgba(16,0,2,${(dark * wear * Math.sin(Math.PI * k) * mix(0.4, 1, rnd(seed + 7))).toFixed(3)})`;
          c.beginPath();
          c.moveTo(...at(k));
          c.lineTo(...at(k + 1.15 / 44));
          c.stroke();
        }
      }
      await pause();
    }
    // Small scratches and specks, dark and light.
    for (let i = 0; i < 130; i++) {
      const x = rnd(i + 300) * w, y = mix(0.01, 0.99, rnd(i + 500)) * h, long = mix(0.5, 9, rnd(i + 700) ** 4), a = rnd(i + 900) * TAU;
      c.strokeStyle = rnd(i + 1100) > 0.6 ? "rgba(255,170,140,0.1)" : "rgba(14,0,2,0.28)";
      c.lineWidth = mix(0.4, 0.9, rnd(i + 1300));
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long);
      c.stroke();
    }
    return canvas;
  };
  const noise = () => sheet(256, 256, (c) => {
    const d = c.createImageData(256, 256);
    for (let i = 0; i < 65536; i++) {
      const v = seeded(i + 1) - seeded(i + 70001);
      d.data.set([v > 0 ? 255 : 0, v > 0 ? 190 : 0, v > 0 ? 170 : 0, Math.abs(v) * 17], i * 4);
    }
    c.putImageData(d, 0, 0);
  });

  return {
    /** Painted ahead and in slices, or the page would stall just as the car drives off. */
    async build(pause: Pause) {
      grain ??= noise();
      await pause();
      rubber = await marks(pause);
    },
    on: () => s.f >= F.go[1] && s.u < 7,
    draw() {
      const { back: c, f, r, W, H, V, wide, look } = s, here = smooth(part(f, F.go[1], F.go[1] + 0.5));
      if (here <= 0) return;
      // How far the floor has gone by, in screens. The light takes its time.
      const gone = Math.max(0, r - F.up[0] - WALL), slow = gone * 0.9;
      c.save();
      const tall = H * TALL, y0 = -((gone * H) % tall);
      c.globalAlpha = here;
      if (rubber) for (let y = y0; y < V; y += tall) c.drawImage(rubber, 0, y, W, tall);

      const fx = W * (wide ? 0.6 + 0.14 * Math.sin(slow * 0.9) : 0.5 + 0.2 * Math.sin(slow * 0.9)), fy = V * (0.52 + 0.1 * Math.cos(slow * 0.7)), far = Math.hypot(W, V);
      // By day the red is as bright as the words can bear, so there the light is mostly in what is left dark.
      const lit = c.createRadialGradient(fx, fy, 0, fx, fy, far * 0.42);
      lit.addColorStop(0, look.day ? "rgba(222,20,12,0.4)" : "rgba(206,22,12,0.62)");
      lit.addColorStop(0.5, look.day ? "rgba(222,20,14,0.2)" : "rgba(170,14,10,0.26)");
      lit.addColorStop(1, "rgba(150,10,8,0)");
      c.fillStyle = lit;
      c.fillRect(0, 0, W, V);
      const edge = c.createRadialGradient(fx, fy, far * 0.16, fx, fy, far * 0.72), deep = look.day ? 0.66 : 0.86;
      for (const [at, a] of [[0, 0], [0.3, 0.16], [0.6, 0.55], [1, 1]]) edge.addColorStop(at, `rgba(34,0,7,${(a * deep).toFixed(3)})`);
      c.fillStyle = edge;
      c.fillRect(0, 0, W, V);

      // Two long soft lights, as on the flank of a car. They cross the window as the floor goes by beneath them.
      for (const [start, pace, angle, long, thick, a] of [[0.15, 0.34, -0.3, 0.75, 0.13, 0.17], [0.75, 0.21, -0.2, 0.5, 0.07, 0.12]]) {
        const way = (((start - slow * pace) % 1.5) + 1.5) % 1.5 - 0.25;
        c.save();
        c.translate(W * (0.5 + 0.3 * Math.sin(slow * pace * 2 + start * 9)), way * V);
        c.rotate(angle);
        c.scale(far * long, far * thick);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
        for (let i = 0; i <= 5; i++) g.addColorStop(i / 5, `rgba(255,112,82,${(a * smooth(1 - i / 5) * clamp(look.day ? 0.4 : 1)).toFixed(3)})`);
        c.fillStyle = g;
        c.fillRect(-1, -1, 2, 2);
        c.restore();
      }

      // As fine as the screen has it, and it goes with the floor.
      if (grain) {
        const fine = 1 / Math.min(2, s.dpr);
        c.scale(fine, fine);
        const down = Math.round((gone * H) / fine) % 256;
        c.translate(0, -down);
        c.fillStyle = c.createPattern(grain, "repeat")!;
        c.fillRect(0, 0, W / fine, V / fine + 256);
      }
      c.restore();
    },
  };
}
