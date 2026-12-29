/**
 * The camera at the end of "How I got here": an illustration, drawn here in flat tones. A rangefinder somebody owns: matte
 * black, muted silver in a few broad shapes, contours that are not quite straight. All the fine detail is in what is cut
 * into the metal and in the glass, which is gl/glass.ts. It is in layers, each standing a little further out than the last,
 * so the lens turns as we go around it. One unit is the radius of the front glass, which is at 0,0.
 */
import { clamp, hex, mix, mixRgb, seeded, smooth, TAU } from "../math";

type Ctx = CanvasRenderingContext2D;
type Points = [number, number][];
const INK = "#0b0a09", CREAM = "#e8dfcc", RED = "#b3301c";

/** Slow, even noise between -1 and 1. */
const sway = (x: number, seed: number) => {
  const i = Math.floor(x), f = smooth(x - i);
  return mix(seeded(i * 7 + seed), seeded((i + 1) * 7 + seed), f) * 2 - 1;
};
const circle = (r: number, x = 0, y = 0, from = 0, to = TAU): Points => {
  const n = Math.max(12, Math.ceil(Math.abs(to - from) * r * 22));
  return Array.from({ length: n + 1 }, (_, i) => [x + Math.cos(from + ((to - from) * i) / n) * r, y + Math.sin(from + ((to - from) * i) / n) * r]);
};
/** Corners [x, y, radius] to an outline with points close enough together to be uneven. */
const outline = (corners: [number, number, number][]): Points => {
  const out: Points = [], n = corners.length;
  const run = (a: [number, number], b: [number, number]) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.06));
    for (let i = 0; i < steps; i++) out.push([mix(a[0], b[0], i / steps), mix(a[1], b[1], i / steps)]);
  };
  const ends = corners.map(([x, y, r], i) => {
    const [px, py] = corners[(i + n - 1) % n], [nx, ny] = corners[(i + 1) % n], p = Math.hypot(px - x, py - y), q = Math.hypot(nx - x, ny - y);
    return { x, y, a: [x + ((px - x) / p) * r, y + ((py - y) / p) * r] as [number, number], b: [x + ((nx - x) / q) * r, y + ((ny - y) / q) * r] as [number, number], r };
  });
  ends.forEach((c, i) => {
    for (let t = 0; c.r && t < 1; t += 0.06 / Math.max(0.12, c.r * 1.6)) out.push([mix(mix(c.a[0], c.x, t), mix(c.x, c.b[0], t), t), mix(mix(c.a[1], c.y, t), mix(c.y, c.b[1], t), t)]);
    run(c.b, ends[(i + 1) % n].a);
  });
  return out;
};
const box = (x: number, y: number, w: number, h: number, r: number) => outline([[x, y, r], [x + w, y, r], [x + w, y + h, r], [x, y + h, r]]);

/** What the hand does. `u`: pixels in a unit, so that fine lines stay fine but never vanish. */
function hand(c: Ctx, u: number) {
  let seed = 1;
  const shaky = (p: Points, by: number): Points => {
    const k = (seed += 13);
    return p.map(([x, y], i) => [x + sway(i * 0.23, k) * by, y + sway(i * 0.23, k + 3) * by]);
  };
  const path = (p: Points) => {
    const d = new Path2D();
    p.forEach(([x, y], i) => (i ? d.lineTo(x, y) : d.moveTo(x, y)));
    return d;
  };
  const me = {
    /** A flat shape, filled, with its own slightly wrong edge. Whatever `inside` draws stays in it. */
    shape(p: Points, fill: string | CanvasGradient, inside?: () => void, by = 0.006) {
      const d = path(shaky(p, by));
      d.closePath();
      c.save();
      c.fillStyle = fill;
      c.fill(d);
      if (inside) {
        c.clip(d);
        inside();
      }
      c.restore();
    },
    /** A line that is pressed harder in some places than in others. One shape, or it would show where its pieces meet. */
    line(p: Points, width: number, color: string, alpha = 1, by = 0.007) {
      const q = shaky(p, by), k = seed, n = q.length;
      const side = (i: number, to: number): [number, number] => {
        const [ax, ay] = q[Math.max(0, i - 1)], [bx, by_] = q[Math.min(n - 1, i + 1)], l = Math.hypot(bx - ax, by_ - ay) || 1;
        const w = Math.max(0.7 / u, width * (0.8 + 0.2 * sway(i * 0.16, k + 5))) * 0.5 * to;
        return [q[i][0] - ((by_ - ay) / l) * w, q[i][1] + ((bx - ax) / l) * w];
      };
      c.globalAlpha = alpha;
      c.fillStyle = color;
      c.fill(path([...q.map((_, i) => side(i, 1)), ...q.map((_, i) => side(n - 1 - i, -1))]));
      c.globalAlpha = 1;
    },
    /** Letters cut into the metal, round the lens: `at` is the angle of their middle, from the top. */
    round(text: string, r: number, size: number, at: number, color: string, weight = 500, track = 1.18) {
      c.font = `${weight} ${size}px ${FONT}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      const wide = [...text].map((l) => (c.measureText(l).width * track + size * 0.06) / r), all = wide.reduce((a, b) => a + b, 0);
      let a = at - all / 2;
      [...text].forEach((l, i) => {
        c.save();
        c.rotate(a + wide[i] / 2 + (seeded(i * 3 + r * 10) - 0.5) * 0.008);
        c.globalAlpha = 0.72 + 0.28 * seeded(i * 7 + 2);
        c.fillStyle = color;
        c.fillText(l, 0, -r + (seeded(i + 4) - 0.5) * size * 0.05);
        c.restore();
        a += wide[i];
      });
      c.globalAlpha = 1;
    },
  };
  return me;
}
let FONT = "sans-serif";

/** Light on something round, from the upper left: 0 in the dark, 1 where it shines. Two lights, as on real metal. */
const shine = (a: number, sharp: number, at = -2.35) => Math.max(0, Math.cos(a - at)) ** sharp + 0.55 * Math.max(0, Math.cos(a - at - 2.9)) ** (sharp * 1.6);

/** A ring of metal, turned on a lathe: the light goes around it. */
function ring(c: Ctx, from: number, to: number, dark: string, light: string, sharp: number, amount: number) {
  const g = c.createConicGradient(0, 0, 0), a = hex(dark), b = hex(light);
  for (let i = 0; i <= 90; i++) g.addColorStop(i / 90, mixRgb(a, b, clamp(shine((i / 90) * TAU, sharp) * amount)));
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, to, 0, TAU);
  c.arc(0, 0, from, 0, TAU, true);
  c.fill();
}

/** How much larger the body is than it is written down here. */
const BODY = 1.22;
/** Everything that is not the lens. */
function body(c: Ctx, u: number) {
  const h = hand(c, u);
  const shell: [number, number, number][] = [[-3.95, -1.62, 0.5], [-1.5, -1.62, 0.02], [-1.32, -1.98, 0.14], [2.38, -1.98, 0.16], [2.5, -1.68, 0.05], [2.88, -1.68, 0.32], [2.88, 2.12, 0.46], [-3.95, 2.12, 0.5]];
  const plate: [number, number, number][] = [...shell.slice(0, 6), [2.88, -0.86, 0.02], [-3.95, -0.86, 0.02]];
  const across = (y: number, from = -3.95, to = 2.88): Points => Array.from({ length: 90 }, (_, i) => [mix(from, to, i / 89), y]);
  /** From one color to the next, down or across. */
  const fade = (x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) => {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    for (const [at, v] of stops) g.addColorStop(at, v);
    return g;
  };
  /** The lens keeps the light from what is behind it, down to the right. */
  const shadow = (alpha: number) => h.shape(circle(1.86, 0.2, 0.22), `rgb(5 5 6 / ${alpha})`);

  // Two plain dials on the top plate, behind its edge.
  for (const [x, y, w] of [[-2.6, -1.62, 0.9], [2.02, -1.98, 0.6]]) {
    const dial = box(x - w / 2, y - 0.24, w, 0.36, 0.05);
    h.shape(dial, "#8f8b81");
    h.line(dial, 0.02, INK);
  }

  // Matte black, with one broad plane of light.
  h.shape(outline(shell), "#131313", () => {
    const g = c.createRadialGradient(-3.1, -0.9, 0, -3.1, -0.9, 4.6);
    [[0, "#302e2b"], [0.55, "#1d1c1b"], [1, "#101010"]].forEach(([at, v]) => g.addColorStop(at as number, v as string));
    c.fillStyle = g;
    c.fillRect(-4, -0.9, 7, 3.1);
    shadow(0.62);
  });

  // Silver, in one soft tone.
  h.shape(outline(plate), "#a5a195", () => {
    c.fillStyle = fade(-3.95, 0, 2.88, 0, [[0, "#8b877d"], [0.3, "#bcb7a9"], [1, "#6c6962"]]);
    c.fillRect(-4, -2, 7, 1.2);
    shadow(0.34);
  });
  h.line(across(-0.86), 0.034, INK, 1, 0.004);
  h.line(across(1.76), 0.03, INK, 1, 0.004);

  /** A window in the plate. */
  const window = (x: number, y: number, w: number, tall: number) => {
    h.shape(box(x - 0.07, y - 0.07, w + 0.14, tall + 0.14, 0.09), "#1d1c1a");
    h.shape(box(x, y, w, tall, 0.05), fade(x, y, x + w, y + tall, [[0, "#4f6a72"], [0.5, "#152026"], [1, "#0f1316"]]), undefined, 0.003);
  };
  window(1.32, -1.74, 0.8, 0.54);
  window(-0.5, -1.7, 0.4, 0.3);
  // Its mark, cut in small.
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.font = `800 0.25px ${FONT}`;
  c.fillStyle = "#191714";
  c.fillText("TM", -3.15, -1.14);

  // The outline last, with an edge of light so that it stands out from the dark behind it.
  const all = outline(shell);
  h.line(all, 0.04, INK, 1, 0.004);
  h.line(all.filter(([x, y], i) => i < all.length / 2 && y < -1.55 && x < 2.3).map(([x, y]) => [x + 0.02, y + 0.03]), 0.013, CREAM, 0.6);
}

const LAYERS: { r: number; out: number; turn: number; front?: boolean; sharp?: number; draw: (c: Ctx, u: number) => void }[] = [
  {
    r: 2.12, out: 0, turn: 0,
    draw(c, u) {
      const h = hand(c, u);
      ring(c, 0.9, 2.08, "#4d4a44", "#ddd6c4", 5, 0.95);
      h.line(circle(2.08), 0.034, INK);
      h.shape(circle(0.062, -1.43, -1.42), RED);
    },
  },
  {
    // What the fingers hold.
    r: 1.9, out: 0.45, turn: 0.2, sharp: 1.3,
    draw(c, u) {
      const h = hand(c, u);
      ring(c, 0.9, 1.86, "#121110", "#8d877a", 6, 0.6);
      h.line(circle(1.86), 0.03, INK);
      c.fillStyle = "rgb(236 228 210 / 0.16)";
      for (let i = 0; i < 40; i++) {
        c.save();
        c.rotate((i / 40) * TAU);
        c.fillRect(1.66, -0.02, 0.16, 0.04);
        c.restore();
      }
      h.line(circle(1.62), 0.02, INK);
    },
  },
  {
    // Around the glass, and in front of it.
    r: 1.56, out: 1, turn: 0, front: true, sharp: 2.2,
    draw(c, u) {
      const h = hand(c, u);
      ring(c, 1.0, 1.52, "#0e0d0c", "#8a8476", 12, 0.5);
      // The bevel goes down to the glass.
      ring(c, 1.0, 1.1, "#060505", "#6f6a5f", 6, 0.5);
      h.line(circle(1.52), 0.03, INK);
      h.line(circle(1.495, 0, 0, 2.8, 5.1), 0.012, CREAM, 0.75);
      h.round("1:1.4/50", 1.29, 0.13, 0.72, CREAM, 400, 1.24);
      h.line(circle(1.105), 0.016, "#000", 1, 0.003);
      h.line(circle(1.004), 0.02, "#000", 1, 0.002);
    },
  },
];
const EDGE = { left: -5.3, top: -2.98, right: 3.72, bottom: 2.8 };

/** Paper under everything: just enough grain that large dark planes show no steps. */
const grain = (() => {
  let tile: HTMLCanvasElement | null = null;
  return (c: Ctx) => {
    if (!tile) {
      tile = Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
      const g = tile.getContext("2d")!, d = g.createImageData(256, 256);
      for (let i = 0; i < 65536; i++) {
        const x = i % 256, y = i >> 8, v = 128 + (seeded(i) - 0.5) * 150 + (seeded((x >> 1) + (y >> 1) * 131) - 0.5) * 60;
        d.data.set([v, v * 0.99, v * 0.96, 255], i * 4);
      }
      g.putImageData(d, 0, 0);
    }
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = "source-atop";
    c.globalAlpha = 0.03;
    c.fillStyle = c.createPattern(tile, "repeat")!;
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
  };
})();

/**
 * The pictures, one step per call to `draw` until `ready`. `size`: pixels in a unit on the page. `sharp`: how many of its own
 * pixels a picture has for each of those.
 */
export function paintCamera(size: number, sharp: number, font: string) {
  const u = size * sharp;
  FONT = font;
  const make = (w: number, h: number, x: number, y: number, scale: number) => {
    const el = Object.assign(document.createElement("canvas"), { width: Math.ceil(w * scale), height: Math.ceil(h * scale) }), c = el.getContext("2d")!;
    c.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
    return { el, c, x, y, w, h, scale };
  };
  const whole = make(EDGE.right - EDGE.left, EDGE.bottom - EDGE.top, EDGE.left, EDGE.top, u);
  const layers = [{ ...whole, out: -0.12, turn: 0, front: false }, ...LAYERS.map((l) => ({ ...make(l.r * 2.04, l.r * 2.04, -l.r * 1.02, -l.r * 1.02, u * (l.sharp ?? 1)), out: l.out, turn: l.turn, front: !!l.front }))];
  const steps = [() => {
    whole.c.scale(BODY, BODY);
    body(whole.c, u * BODY);
    grain(whole.c);
  }].concat(LAYERS.map((l, i) => () => {
    const { c, scale } = layers[i + 1];
    l.draw(c, scale);
    grain(c);
  }));
  let done = 0;
  return {
    layers,
    get ready() {
      return done === steps.length;
    },
    draw: () => steps[done++](),
  };
}
