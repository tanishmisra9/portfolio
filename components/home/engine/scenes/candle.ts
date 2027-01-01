import { clamp, easeOut, hex, mix, mixRgb, overshoot, part, seeded, smooth, TAU } from "../math";
import { createLines } from "../reveal";
import { box, fitLine, sheet, type Ctx, type Stage } from "../stage";
import { Z } from "../timeline";

/**
 * A candle flame as a photograph has it, drawn once, pixel by pixel: blue where it starts, a dim hollow around the wick, a
 * nearly white heart above that, amber then orange towards the edge, and a tip that thins into the air. No edge is hard,
 * and the higher up the softer.
 */
function paintFlame(): HTMLCanvasElement {
  const W = 144, H = 384, ease = (a: number, b: number, v: number) => smooth(part(v, a, b));
  const tone = (a: number[], b: number[], k: number) => a.map((v, i) => mix(v, b[i], k));
  return sheet(W, H, (c) => {
    const picture = c.createImageData(W, H);
    for (let j = 0, i = 0; j < H; j++) {
      // `v`: 0 at the foot, 1 at the tip.
      const v = 1 - (j + 0.5) / H, round = 0.26;
      // Half as wide as the picture at its widest, rounded below and drawn out above.
      const half = 0.8 * (v < round ? Math.sqrt(Math.max(0, 1 - ((round - v) / round) ** 2)) : Math.max(0, 1 - ((v - round) / (1 - round)) ** 1.7) ** 1.15);
      for (let k = 0; k < W; k++, i += 4) {
        const u = ((k + 0.5) / W) * 2 - 1, soft = 0.16 + 0.34 * v, d = half > 0.001 ? Math.abs(u) / half : 9;
        let alpha = (1 - ease(1 - soft, 1 + soft * 0.7, d)) * (1 - 0.65 * ease(0.74, 1, v));
        if (alpha <= 0) continue;
        let rgb = tone(tone([255, 248, 222], [255, 196, 78], ease(0.22, 0.66, d)), [255, 122, 24], ease(0.62, 0.98, d));
        rgb = tone(rgb, [255, 128, 30], 0.75 * ease(0.56, 0.98, v));
        const hollow = (1 - ease(0.12, 0.56, d)) * (1 - ease(0.16, 0.38, v)) * ease(0, 0.07, v);
        rgb = tone(rgb, [140, 66, 30], hollow);
        alpha *= 1 - 0.5 * hollow;
        const blue = (1 - ease(0.07, 0.27, v)) * (0.35 + 0.65 * ease(0.15, 0.75, d));
        rgb = tone(rgb, [62, 104, 255], blue);
        alpha *= 1 - 0.32 * blue;
        picture.data.set([rgb[0], rgb[1], rgb[2], alpha * 255], i);
      }
    }
    c.putImageData(picture, 0, 0);
  });
}

/** Where wax runs over the front of the lip, how far across (-1 to 1), and how far each had run before anyone came. */
const RUNS = [[-0.76, 54], [-0.34, 0], [0.38, 34], [0.62, 0], [0.84, 16]] as const;
/** The order they run in while the candle burns, and the seconds each run takes. */
const TURN = [1, 3, 0, 4, 2], RUN = 12;

/**
 * How far the run down track `i` has set, and where its bead is, after `age` seconds of burning, for a candle drawn at the
 * size the design is in. A run starts again from the lip, comes down the track the last one left and ends a little lower.
 */
function ran(i: number, age: number, most: number): { length: number; bead: number; running: number } {
  const k = Math.floor(age / RUN), n = TURN.length, place = TURN.indexOf(i);
  const done = Math.floor(k / n) + (place < k % n ? 1 : 0), after = (times: number) => Math.max(RUNS[i][1], Math.min(most, RUNS[i][1] + times * (10 + 16 * seeded(i + 11))));
  const set = done || RUNS[i][1] ? after(done) : 0;
  if (TURN[k % n] !== i) return { length: set, bead: set, running: 0 };
  // Quick while it is hot, then slower as it sets.
  const p = easeOut((age % RUN) / RUN), bead = after(done + 1) * p;
  return { length: Math.max(set, bead), bead, running: 1 - p };
}

/** The candle itself: round in the light, lit from inside near the top, with a pool of melted wax and what ran over. */
function paintWax(c: Ctx, x: number, top: number, w: number, H: number, V: number, z: number, age: number, lit: number, look: Stage["look"], wax: (from: string, to: string) => string) {
  const left = x - w / 2, rim = Math.max(9, w * 0.055), fill = (style: CanvasGradient | string) => {
    c.fillStyle = style;
    c.fill();
  };
  const oval = (cx: number, cy: number, rx: number, ry: number) => {
    c.beginPath();
    c.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  };
  // The lip is never a true oval: it has slumped a little here and there.
  const lip = (a: number) => [x + (w / 2) * Math.cos(a), top + 3 + rim * Math.sin(a) + (2.6 * Math.sin(a * 3 + 1.3) + 1.5 * Math.sin(a * 7 + 0.4)) * z * Math.abs(Math.sin(a))] as const;
  const front = (at: number) => lip(Math.acos(clamp((at - x) / (w / 2), -1, 1)))[1];
  const down = c.createLinearGradient(0, top, 0, top + H * 0.42);
  [["#ffefcb", 0], ["#f8d498", 0.14], ["#d79a5c", 0.48], ["#8a4f27", 1]].forEach(([to, at], i) => down.addColorStop(at as number, wax(look.wax[i], to as string)));
  const body = () => box(c, left, top, w, V * 1.2, [rim, rim, 0, 0]);
  body();
  fill(down);

  // What ran over. Drawn before the light and shade of the body, so it takes the same ones and is part of the candle.
  const runs = RUNS.map(([u], i) => {
    const at = x + u * (w / 2), thick = (6.5 + 3 * seeded(i + 3)) * z, run = ran(i, age, 46 + 50 * seeded(i + 17));
    return { i, at, thick, edge: front(at) - 2, long: run.length * z, bead: run.bead * z, running: run.running };
  }).filter((d) => d.long > 2);
  for (const d of runs) {
    // A run just starting is a small swelling of the same shape, not a ball stuck on the lip.
    const { at, edge, long } = d, thick = Math.min(d.thick, long / 3.6), neck = thick * 0.62, end = thick * 0.86;
    const sway = (seeded(d.i + 21) - 0.5) * thick * 1.3;
    const foot = at + sway * Math.min(1, long / (90 * z)), waist = at + sway * 0.2;
    c.beginPath();
    c.moveTo(at - thick * 2.4, edge - 2);
    c.bezierCurveTo(at - thick * 0.9, edge + thick * 0.3, waist - neck, edge + long * 0.22, waist - neck * 0.75, edge + long * 0.45);
    c.bezierCurveTo(waist - neck * 0.6, edge + long * 0.68, foot - end, edge + long - end * 2.1, foot - end, edge + long - end);
    c.arc(foot, edge + long - end, end, Math.PI, 0, true);
    c.bezierCurveTo(foot + end, edge + long - end * 2.1, waist + neck * 0.6, edge + long * 0.68, waist + neck * 0.75, edge + long * 0.45);
    c.bezierCurveTo(waist + neck, edge + long * 0.22, at + thick * 0.9, edge + thick * 0.3, at + thick * 2.4, edge - 2);
    c.closePath();
    c.save();
    c.shadowColor = `rgba(104,46,12,${0.34 * (0.4 + 0.6 * lit)})`;
    c.shadowBlur = 7 * z;
    c.shadowOffsetX = 1.5 * z;
    c.shadowOffsetY = 1.5 * z;
    fill(down);
    c.restore();
    const round = c.createLinearGradient(waist - end, 0, waist + end, 0);
    for (const [p, colour] of [[0, "rgba(255,240,205,0)"], [0.35, `rgba(255,246,222,${0.28 * (0.4 + 0.6 * lit)})`], [0.7, "rgba(255,240,205,0)"], [1, "rgba(150,82,30,0.07)"]] as const) round.addColorStop(p, colour);
    fill(round);
  }

  body();
  // Round: darker to the sides, the left one a little less.
  const across = c.createLinearGradient(left, 0, left + w, 0);
  for (const [at, shade] of [[0, 0.46], [0.09, 0.22], [0.3, 0], [0.55, 0], [0.8, 0.2], [1, 0.55]]) across.addColorStop(at, `rgba(58,24,6,${shade * (0.45 + 0.55 * lit)})`);
  fill(across);
  if (lit > 0) {
    // The flame shines into the wax: it glows from within just under the pool.
    const within = c.createRadialGradient(x, top, 0, x, top, w * 0.9);
    within.addColorStop(0, `rgba(255,186,84,${0.62 * lit})`);
    within.addColorStop(0.45, `rgba(255,146,52,${0.24 * lit})`);
    within.addColorStop(1, "rgba(255,130,40,0)");
    fill(within);
  }
  // A bead on its way down, still hot, so it catches the light.
  for (const d of runs) {
    // It shows as hot once it is clear of the lip.
    const shows = d.running * clamp((d.bead - d.thick * 2.5) / (d.thick * 2));
    if (shows <= 0.02) continue;
    const r = d.thick * (0.86 + 0.24 * d.running), y = d.edge + Math.max(d.thick, d.bead - r), k = d.bead / Math.max(d.long, 1);
    const at = d.at + (seeded(d.i + 21) - 0.5) * d.thick * 1.3 * Math.min(1, d.long / (90 * z)) * k * k;
    const hot = c.createRadialGradient(at - r * 0.25, y - r * 0.2, 0, at, y, r);
    hot.addColorStop(0, `rgba(255,244,214,${0.42 * shows * lit})`);
    hot.addColorStop(0.65, `rgba(255,214,140,${0.22 * shows * lit})`);
    hot.addColorStop(1, "rgba(255,200,120,0)");
    oval(at, y, r, r * 1.15);
    fill(hot);
  }
  // The top: the rim of wax, and the pool sunk into it, deepest and darkest about the wick.
  c.beginPath();
  for (let i = 0; i <= 96; i++) c.lineTo(...lip((i / 96) * TAU));
  fill(wax(look.wax[0], "#ffe2ab"));
  const pool = c.createRadialGradient(x, top + 5, 0, x, top + 5, w * 0.42);
  pool.addColorStop(0, wax(look.wax[3], "#a9651f"));
  pool.addColorStop(0.2, wax(look.wax[2], "#ffc766"));
  pool.addColorStop(1, wax(look.wax[2], "#e39c48"));
  oval(x, top + 4, w * 0.42, rim * 0.68);
  fill(pool);
  c.lineWidth = 1.5;
  c.strokeStyle = `rgba(255,247,224,${0.25 + 0.55 * lit})`;
  c.beginPath();
  for (let i = 2; i <= 46; i++) c.lineTo(...lip((i / 96) * TAU));
  c.stroke();
}

/** It lights, and what it lights is the text. It leaves like a sun: still burning, it sets behind the dashboard that comes up (toyota.ts). */
export function createCandle(s: Stage, ground: (u: number) => string) {
  const section = s.el("candle"), name = s.el("candle-name"), lines = createLines(s, section);
  let below = 0;
  /** Seconds it has burned in front of the reader, and when it was last drawn. It melts by this. */
  let age = 0, last = 0;

  let sprite: HTMLCanvasElement | null = null;
  /** `x`, `y`: where its foot is. `lean`: how far the tip stands off to the side. */
  const flame = (c: Ctx, x: number, y: number, w: number, h: number, lean: number) => {
    sprite ??= paintFlame();
    c.save();
    // Added to the dark as light is. On a bright page that only washes it out.
    if (!s.look.day) c.globalCompositeOperation = "lighter";
    c.translate(x, y);
    c.transform(1, 0, -lean / h, 1, 0, 0);
    c.drawImage(sprite, -w / 2, -h, w, h);
    c.restore();
  };
  return {
    layout() {
      fitLine(name, name.parentElement!.clientWidth);
      lines.layout();
      const text = section.firstElementChild as HTMLElement;
      below = text.offsetTop + text.offsetHeight;
    },
    drawText() {
      const [a, b] = s.tl.hold.candle;
      // While the last of the coffee is still leaving, so nothing stands still in between.
      lines.draw(a - 0.12, b - 0.1);
    },
    /** From where it starts to rise. It lights before it has quite come to rest, so the scroll always does something. */
    on: () => s.r > s.tl.hold.candle[0] - 0.4 && s.u < Z.stream[1],
    /** On the coffee it is drawn without the room. Returns whether the flame is burning. */
    draw(c: Ctx): boolean {
      const { r, u, W, H, V, unit, wide, look, still, time } = s, [k0] = s.tl.hold.candle;
      const leave = part(u, ...Z.stream), burning = 1 - smooth(part(leave, 0.4, 0.85)), lit = easeOut(part(r, k0 - 0.06, k0 + 0.38)) * burning, up = easeOut(part(r, k0 - 0.4, k0 + 0.16));
      // On a phone it stands below the text, however long that is.
      const rest = wide ? H * 0.6 : Math.max(H * 0.76, Math.min(H * 0.97, below + (unit / 390) * 184 + 48));
      if (lit > 0) age += clamp(time - last, 0, 0.1);
      last = time;
      // It burns down, slower as it goes, and the flame and lip go down with it.
      const z0 = unit / 390, sink = 26 * z0 * (1 - Math.exp(-age / 180));
      const top = rest + sink + ((1 - up) * 0.45 + 0.62 * leave ** 1.4) * H, x = wide ? W * 0.75 : W / 2, flicker = still ? 1 : 1 + 0.035 * Math.sin(time * 9) + 0.03 * Math.sin(time * 23.3);
      const flare = still ? 0 : (wide ? 1 : 0.2) * Math.sin(Math.PI * part(r, k0 + 1.1, k0 + 1.6));
      if (c === s.back) {
        c.fillStyle = leave > 0 ? ground(u) : look.room;
        c.fillRect(0, 0, W, V);
      }
      if (lit > 0) {
        // Only as much light as one flame gives.
        const y = top - 90 * z0, g = c.createRadialGradient(x, y, 0, x, y, unit * 1.95 * (0.25 + 0.75 * lit) * flicker * (1 + 0.12 * flare));
        for (const [p, a] of [[0, 0.5], [0.08, 0.34], [0.2, 0.2], [0.4, 0.095], [0.65, 0.032], [1, 0]]) {
          g.addColorStop(p, look.day ? `rgba(${look.halo},${Math.min(1, a * lit * 1.7)})` : `rgba(255,${Math.floor(168 - 60 * p)},${Math.floor(92 - 50 * p)},${a * lit})`);
        }
        c.fillStyle = g;
        c.fillRect(0, 0, W, V);
      }
      if (up <= 0) return false;
      const w = unit * (wide ? 0.74 : 0.62), wax = (from: string, to: string) => mixRgb(hex(from), hex(to), lit);
      paintWax(c, x, top, w, H, V, z0, age, lit, look, wax);
      // The wick stands tall enough that the flame burns clear of the far side of the lip, against the dark.
      const foot = top + 1 - Math.max(9, w * 0.055), tip = foot - 22 * z0, bent = x + 4 * z0;
      const wick = () => {
        c.lineWidth = Math.max(2.5, w * 0.016);
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(x, top + 4);
        c.bezierCurveTo(x + z0, mix(top, tip, 0.4), x - z0, mix(top, tip, 0.75), bent, tip);
        c.stroke();
      };
      if (lit > 0) {
        const z = z0 * (1 + 0.25 * flare) * Math.sqrt(burning);
        // It breathes: never two waves that fall in step.
        const height = 128 * (still ? 1 : 1 + 0.055 * Math.sin(time * 7.3) * Math.sin(time * 2.1) + 0.028 * Math.sin(time * 17.7));
        const wide0 = 48 * (still ? 1 : 1 - 0.03 * Math.sin(time * 11.4));
        const lean = still ? 0 : Math.sin(time * 2.3) * 3.4 + Math.sin(time * 5.9) * 1.4 + clamp(s.dr, -0.05, 0.05) * -260;
        flame(c, x, foot, wide0 * z * overshoot(part(lit, 0, 0.5)), height * z * overshoot(part(lit, 0, 0.6)), lean * z);
      }
      // Over the flame: charred, and red hot at the end that is in it.
      const char = c.createLinearGradient(0, top, 0, tip);
      char.addColorStop(0, wax(look.wick, "#1d0b04"));
      char.addColorStop(0.72, wax(look.wick, "#2a1004"));
      char.addColorStop(1, wax(look.wick, "#e0651c"));
      c.strokeStyle = char;
      wick();
      return lit > 0;
    },
  };
}
export type CandleScene = ReturnType<typeof createCandle>;
