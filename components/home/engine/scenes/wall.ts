import { clamp, hex, mix, mixRgb, part, seeded, smooth } from "../math";
import { DAY } from "../palette";
import { F, wallAt } from "../timeline";
import { sheet, type Ctx, type Stage } from "../stage";

/** The headline's own red, before the scene behind it shows through. */
const HEADLINE = hex("#e10600");
/** Room between the f and the 1, in ems. In Poppins they would touch. */
const APART = 0.05;

interface Word {
  /** In the first or the last line: those stay whole, and the flag is between them. */
  whole: boolean;
  text: string;
  x: number;
  y: number;
  /** Which row of squares it is in, and whether that square is dark. */
  row: number;
  dark: boolean;
  /** When it lights up: a random height, a moment, and its own flicker. */
  at: number;
  from: number;
  seed: number;
}
interface Last {
  text: string;
  x: number;
  y: number;
  size: number;
  red: boolean;
  chars: { c: string; x: number; order: number }[];
}
/** Speed ramps up over the first 40%, holds, and eases off over the last 25%. */
const softZoom = (() => {
  const n = 200, sum = [0];
  for (let i = 1; i <= n; i++) {
    const x = (i - 0.5) / n;
    sum.push(sum[i - 1] + smooth(part(x, 0, 0.4)) * (1 - 0.8 * smooth(part(x, 0.75, 1))));
  }
  return (z: number) => {
    const p = clamp(z) * n, i = Math.min(n - 1, Math.floor(p));
    return mix(sum[i], sum[i + 1], p - i) / sum[n];
  };
})();

/**
 * "I really really like f1", as one moving column. The "really"s light up like tubes as they come up the screen, and set
 * themselves into a checkered flag. Then one steady zoom goes through the upright of the "1", into the car scene.
 */
export function createWall(s: Stage) {
  const c = s.back;
  let last: Last[] = [], words: Word[] = [], size = 1, square = 1, y0 = 0, end = 1;
  /** Where the upright of the "1" is, and how wide, in ems: the zoom goes through it whatever the typeface. */
  let stem = [0.2, 0.17];
  /** The f and the 1 as a picture, to ask what is red where: 400px letters, or a word flips too early in the zoom. */
  const PIC = { size: 400, w: 400, h: 480, x: 40, y: 400 };
  let shapes: Uint8ClampedArray[] = [];
  /** Where the zoom is: its middle, where that is on the screen, how large, and how far the line still has to come. */
  const at = { fx: 0, fy: 0, cx: 0, cy: 0, scale: 1, dy: 1e9 };

  const setFont = (f: number, on: Ctx = c) => {
    on.font = `800 ${f}px ${s.sans}`;
    on.letterSpacing = `${-0.025 * f}px`;
  };
  const measure = (t: string, f: number) => {
    setFont(f);
    return c.measureText(t);
  };

  return {
    layout() {
      const { W, H, wide, edge, nav } = s, room = W - 2 * edge;
      const fit = (t: string) => {
        const m = measure(t, 100);
        return (room / (m.actualBoundingBoxRight + m.actualBoundingBoxLeft + APART * 100)) * 100;
      };
      // What the wall lands on, on one line.
      const big = Math.min(fit("like f1"), H * 0.5), cap = 0.7, baseline = (H + nav) / 2 + (big * cap) / 2;
      let x = edge + measure("like", big).actualBoundingBoxLeft;
      last = ["like", "f", "1"].map((text, i) => {
        const chars = [...text].map((ch, j) => ({ c: ch, x: measure(text.slice(0, j + 1), big).width - measure(ch, big).width, order: 0 }));
        const o: Last = { text, x, y: baseline, size: big, red: i > 0, chars };
        x += measure(i ? text : `${text} `, big).width + (i ? APART * big : 0);
        return o;
      });
      const all = last.flatMap((o) => o.chars);
      all.forEach((ch, i) => (ch.order = i / all.length));
      // One long column: the sentence starts mid-screen, then enough rows that it passes at the speed of the scroll.
      const k = wide ? 7 : 4;
      // The first line is "I" and as many "really"s as the rows below have, so it reaches the same right edge.
      size = fit(["I", ...Array(k).fill("really")].join(" "));
      const dy = size * 0.94, top = (H + nav) / 2 + size * 0.25, left = measure("really", size).actualBoundingBoxLeft, step = measure("really ", size).width;
      const column = (room - left - measure("really", size).actualBoundingBoxRight) / (k - 1);
      const rows = Math.max(2, Math.round(step / dy)), n = 1 + rows * Math.round((H * 1.3 + baseline - big * cap - top - 2 * dy) / dy / rows), lines = n + 1;
      const start = edge + measure("I", size).actualBoundingBoxLeft, gap = measure("I ", size).width;
      words = [{ whole: true, text: "I", x: start, y: top, row: 0, dark: false, at: 0, from: 0.5, seed: 0.3 }];
      for (let i = 0; i < k; i++) words.push({ whole: true, text: "really", x: start + gap + i * step, y: top, row: 0, dark: false, at: 0, from: 0.6 + i * 0.05, seed: seeded(i + 77) });
      for (let i = k; i < lines * k; i++) {
        const line = Math.floor(i / k), row = Math.floor((line - 1) / rows);
        words.push({ whole: line === n, text: "really", x: edge + left + (i % k) * column, y: top + line * dy, row, dark: (row + (i % k)) % 2 === 1, at: seeded(i + 11), from: 0.72 + line * 0.03 + seeded(i + 31) * 0.1, seed: seeded(i + 77) });
      }
      square = rows * dy;
      y0 = top + dy - size * 0.8;
      end = top + lines * dy - (baseline - big * cap) + dy * 0.3;
      c.letterSpacing = "0px";
    },
    /** Reads pixels back, so it is not part of the cheap layout. */
    build() {
      sheet(300, 300, (x) => {
        x.font = `800 300px ${s.sans}`;
        x.fillText("1", 30, 280);
        const d = x.getImageData(0, 184, 300, 1).data;
        let a = -1, b = 0;
        for (let i = 0; i < 300; i++) if (d[i * 4 + 3] > 200) { if (a < 0) a = i; b = i + 1; }
        if (a >= 0) stem = [((a + b) / 2 - 30) / 300, ((b - a) / 300) * 0.94];
      }, { willReadFrequently: true });
      shapes = ["f", "1"].map((ch) => {
        let data = new Uint8ClampedArray();
        sheet(PIC.w, PIC.h, (x) => {
          x.font = `800 ${PIC.size}px ${s.sans}`;
          x.fillText(ch, PIC.x, PIC.y);
          data = x.getImageData(0, 0, PIC.w, PIC.h).data;
        }, { willReadFrequently: true });
        return data;
      });
    },
    /** Whether the red of "f1" is at this spot of the screen. */
    onRed(x: number, y: number) {
      return shapes.some((data, i) => {
        const o = last[i + 1], k = PIC.size / o.size;
        // Between two pixels of the picture, or the edge is off by up to six on the screen. A pixel's middle is at a half.
        const px = ((x - at.cx) / at.scale + at.fx - o.x) * k + PIC.x - 0.5, py = Math.round(((y - at.cy) / at.scale + at.fy - at.dy - o.y) * k + PIC.y - 0.5), i0 = Math.floor(px);
        if (i0 < 0 || i0 > PIC.w - 2 || py < 0 || py >= PIC.h) return false;
        const a = (py * PIC.w + i0) * 4 + 3;
        return mix(data[a], data[a + 4], px - i0) > 127;
      });
    },
    /** Returns whether something flickers by itself. */
    draw(): boolean {
      const { W, H, V, f, look, still, time, nav } = s, raw = wallAt(s.r);
      const one = last[last.length - 1], fx = one.x + one.size * stem[0], fy = one.y - one.size * 0.32;
      let flickers = false;
      c.fillStyle = look.paper;
      c.fillRect(0, 0, W, V);
      // The zoom: one plane, one move. The scale multiplies by the same amount for each bit of scroll, which is what the
      // eye reads as a steady speed, with a soft start and a soft landing.
      const full = Math.max(W / (stem[1] * one.size), V / (0.72 * one.size)) * 1.35, e = softZoom(part(f, ...F.zoom)), scale = full ** e, m = part(e, 0, 0.6);
      const pan = m * m * m * (m * (6 * m - 15) + 10), cx = mix(fx, W / 2, pan), cy = mix(fy, H / 2, pan), open = s.deep ? smooth(part(e, 0.12, 0.5)) : 0;
      const q = part(raw, 0.7, 3.1), off = ((q < 0.12 ? (q * q) / 0.24 : q > 0.88 ? 0.88 - (1 - q) ** 2 / 0.24 : q - 0.06) / 0.88) * end, dy = end - off;
      Object.assign(at, { fx, fy, cx, cy, scale, dy });
      // Only the few coming on flicker, each out of step and at most three times a second, so the screen never flashes.
      const tube = (on: number, seed: number) => {
        if (on >= 1 || still) return 1;
        if (on <= 0) return 0;
        flickers = true;
        const t = time * 6 + seed * 50, j = Math.floor(t), from = Math.floor(seed * 900);
        const n = mix(seeded((j % 97) + from), seeded(((j + 1) % 97) + from), smooth(t - j));
        return mix(n > 0.5 ? 1 : 0.12, 1, on ** 3) * clamp(on * 4);
      };
      if (q < 1) {
        const dim = 1 - smooth(part(raw, 2.74, 3.06));
        c.fillStyle = look.ink;
        setFont(size);
        for (const w of words) {
          const y = w.y - off;
          if (y < nav || y > V + size) continue;
          const under = smooth(part(y - size * 0.76 - nav, -size * 0.1, size * 0.55));
          c.globalAlpha = under * tube(Math.min(clamp((H - size * 0.5 - H * 0.18 * w.at - y) / (H * 0.24)), clamp((raw - w.from) / 0.16)), w.seed) * dim;
          // Once lit, every other block of words goes out. The same squares are black in both modes: by night those words
          // go out, by day they are the ones that stay.
          if (!w.whole && w.dark !== (look === DAY)) c.globalAlpha *= 1 - (still ? 1 : smooth(part(H * 0.76 - (y0 + (w.row + 0.5) * square - off), 0, H * 0.16)));
          c.fillText(w.text, w.x, y);
        }
        c.globalAlpha = 1;
      }
      const lit = part(raw, 2.44, 3.12);
      if (dy < V) for (const o of last) {
        const word = () => {
          c.save();
          c.translate(cx, cy);
          c.scale(scale, scale);
          c.translate(o.x - fx, o.y - fy + dy);
          if (lit < 1 && !still) {
            // The last words fade in letter by letter, with no flicker.
            const a = c.globalAlpha * smooth(part(H - 10 - o.y - dy, 0, H * 0.08));
            for (const ch of o.chars) {
              const k = smooth(clamp((lit - ch.order * 0.6) / 0.4));
              c.globalAlpha = a * k;
              c.fillText(ch.c, ch.x, o.size * 0.1 * (1 - k));
            }
          } else c.fillText(o.text, 0, 0);
          c.restore();
        };
        setFont(o.size);
        if (o.red) {
          // The red words are a window: the car scene is already running behind them.
          if (open) {
            c.globalCompositeOperation = "destination-out";
            c.globalAlpha = 1;
            word();
            c.globalCompositeOperation = "source-over";
          }
          if (open < 1) {
            c.globalAlpha = 1 - open;
            c.fillStyle = s.deep ? mixRgb(HEADLINE, hex(look.glow), open) : mixRgb(HEADLINE, hex(look.red), smooth(part(e, 0.12, 0.5)));
            word();
          }
          continue;
        }
        // "like" clears the frame first, so only the 1 is left to move toward.
        c.globalAlpha = 1 - smooth(part(e, 0.004, 0.06));
        if (c.globalAlpha > 0) {
          c.fillStyle = look.ink;
          word();
        }
      }
      c.globalAlpha = 1;
      c.letterSpacing = "0px";
      return flickers;
    },
  };
}
export type WallScene = ReturnType<typeof createWall>;
