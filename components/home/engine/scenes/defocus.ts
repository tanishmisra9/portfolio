/**
 * A headline seen out of focus, the way a lens does it: every point of light spreads into a disc the shape of the aperture.
 * (A CSS blur smears instead, which never looks like a photograph.) The headline is drawn once at a few depths, from its own
 * letters and in the light of its period, and afterwards only cross-faded, so scrolling stays cheap. The text itself is
 * never touched. The small print has no picture: it is weak light, and is gone before the headline is soft.
 */
import { clamp, hex, mix, seeded } from "../math";
import { sheet } from "../stage";
import { GLOW } from "./light";

/** Radius of the disc at each depth, in pixels under a 60px headline, and at what size it is worked out. */
const DEPTHS = [{ r: 3.5, scale: 0.6 }, { r: 8.5, scale: 0.4 }, { r: 18, scale: 0.28 }, { r: 36, scale: 0.16 }];
/** How far the disc is cut at the edge of the window: half the distance between the two, in radii. */
const NARROW = 0.42;
/** Room around the text for the light to spill into, in headline sizes. */
const ROOM = 1.7;
/**
 * What a lens does: the light of every point goes evenly into a disc, a little more of it to the edge. In real numbers, not
 * by stamping on a canvas: there each faint layer is rounded, and hundreds of them turn into stripes and wrong colors.
 * `n`: where in the window it is, 1 being its edge. Towards there the barrel cuts into the disc from two sides, and it narrows
 * like a cat's eye.
 */
function spread(from: Float32Array, w: number, h: number, radius: number, [nx, ny] = [0, 0]): Float32Array {
  const out = new Float32Array(w * h), sums = new Float32Array((w + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0, i = y * (w + 1), sum = 0; x < w; x++) sums[i + x + 1] = sum += from[y * w + x];
  for (const [r, part] of [[radius, 1.3], [radius * 0.85, -0.3]]) {
    const rows = Math.ceil(r), ends: [number, number][] = [], cut = (NARROW * r * Math.min(1, Math.hypot(nx, ny))) / (Math.hypot(nx, ny) || 1);
    // What two discs, set apart along the line from the middle of the window, have in common.
    const half = (v: number) => Math.sqrt(Math.max(0, r * r - v * v)), dx = nx * cut, dy = ny * cut;
    let area = 0;
    for (let v = -rows; v <= rows; v++) {
      const a = half(v - dy), b = half(v + dy), lo = a && b ? Math.max(dx - a, -dx - b) : 0, hi = a && b ? Math.min(dx + a, b - dx) : 0;
      ends.push(hi > lo ? [lo, hi] : [0, 0]);
      area += Math.max(0, hi - lo);
    }
    for (let v = -rows; v <= rows; v++) {
      // The ends of a row count for the part of a pixel they cover, or a small disc has corners.
      const [lo, hi] = ends[v + rows], k = part / area, i = Math.floor(lo), j = Math.floor(hi) + 1, p = lo - i, q = hi - j + 1;
      if (lo === hi) continue;
      for (let y = Math.max(0, -v); y < Math.min(h, h - v); y++) {
        const row = (y + v) * (w + 1), line = (y + v) * w, to = y * w;
        for (let x = 0; x < w; x++) {
          const a = Math.min(w, Math.max(0, x + i)), b = Math.max(0, Math.min(w, x + j));
          out[to + x] += k * (sums[row + b] - sums[row + a] - (x + i >= 0 && a < w ? p * from[line + a] : 0) + (x + j >= 0 && b < w ? q * from[line + b] : 0));
        }
      }
    }
  }
  return out;
}

/** Color fringes, as a lens has them: how much wider than the green the edge of one color is, and no more than that. */
const FRINGE = 0.1;
/** `from`, read this far off: between four pixels. */
function shift(from: Float32Array, w: number, h: number, dx: number, dy: number): Float32Array {
  const out = new Float32Array(w * h), at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : from[y * w + x]);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const u = x - dx, v = y - dy, a = Math.floor(u), b = Math.floor(v), p = u - a, q = v - b;
    out[i] = mix(mix(at(a, b), at(a + 1, b), p), mix(at(a, b + 1), at(a + 1, b + 1), p), q);
  }
  return out;
}

interface Letter { text: string; x: number; y: number; w: number; font: string; color: string; alpha: number; bold: boolean }

/** Where every letter is, in the headline's own pixels. */
function read(el: HTMLElement): Letter[] {
  const base = el.getBoundingClientRect(), out: Letter[] = [], range = document.createRange();
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const style = getComputedStyle(node.parentElement!), bold = Number(style.fontWeight) > 600;
    // Grey text is often see-through text.
    let alpha = 1;
    for (let e: HTMLElement | null = node.parentElement; e && e !== el; e = e.parentElement) alpha *= Number(getComputedStyle(e).opacity);
    // Letter by letter: they are set tighter than the font has them, and not every browser can do that on a canvas.
    for (const m of (node.textContent ?? "").matchAll(/\S/g)) {
      range.setStart(node, m.index);
      range.setEnd(node, m.index + 1);
      const b = range.getBoundingClientRect();
      out.push({ text: m[0], x: b.left - base.left, y: b.top + b.height / 2 - base.top, w: b.width, font: `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`, color: style.color, alpha, bold });
    }
  }
  return out;
}

/** A letter where the page has it. "middle" is the middle of the em box, the line's is a little higher in Poppins. A browser
 * gives a line whole pixels above and below its baseline. */
function write(c: CanvasRenderingContext2D, l: Letter, x: number, y: number) {
  c.font = l.font;
  const m = c.measureText(l.text);
  c.fillText(l.text, x, y + (Math.round(m.fontBoundingBoxAscent) - Math.round(m.fontBoundingBoxDescent)) / 2);
}

/**
 * A block of text as it looks on the page: what the lens at the end takes over from it (gl/glass.ts). With `radius`, the same
 * out of focus, as the headlines are: each point a disc, and here and there one bright enough that the disc shows. `room`
 * is kept around it for the light to go into.
 */
export function picture(el: HTMLElement, scale: number, room: number, radius = 0) {
  const letters = read(el), base = el.getBoundingClientRect(), links = [...el.querySelectorAll("a")];
  const w = el.offsetWidth + room * 2, h = el.offsetHeight + room * 2;
  return sheet(w * scale, h * scale, (c) => {
    c.scale(scale, scale);
    c.translate(room, room);
    c.textBaseline = "middle";
    for (const l of letters) {
      c.fillStyle = l.color;
      c.globalAlpha = l.alpha;
      write(c, l, l.x, l.y);
    }
    for (const a of links) {
      const style = getComputedStyle(a);
      if (!style.textDecorationLine.includes("underline")) continue;
      // Under the words, not under the room around them.
      const words = document.createRange();
      words.selectNodeContents(a);
      const b = words.getBoundingClientRect(), size = parseFloat(style.fontSize);
      c.fillStyle = style.textDecorationColor;
      c.fillRect(b.left - base.left, b.top - base.top + b.height / 2 + size * 0.5 + 0.6, b.width, Math.max(1, parseFloat(style.textDecorationThickness) || size / 16));
    }
    if (!radius) return;
    const { width: W, height: H } = c.canvas, d = c.getImageData(0, 0, W, H), r = radius * scale;
    const light = new Float32Array(W * H);
    for (let i = 0; i < light.length; i++) light[i] = (d.data[i * 4 + 3] / 255) * 1.3;
    letters.forEach((l, i) => {
      if (seeded(i * 7 + 1) > 0.08) return;
      light[Math.round((l.y + room) * scale) * W + Math.round((l.x + room + l.w / 2) * scale)] += Math.PI * r * r * (0.08 + 0.14 * seeded(i * 11 + 4));
    });
    const ink = getComputedStyle(el).color.match(/\d+/g)!.map(Number);
    spread(light, W, H, r).forEach((v, i) => d.data.set([ink[0], ink[1], ink[2], Math.min(1, v) * 255], i * 4));
    c.putImageData(d, 0, 0);
  }, { willReadFrequently: radius > 0 });
}

/**
 * `el`: a moment, standing flat. `lean`: how far red stands apart from blue where it hangs, outwards from the middle of the
 * window, in its own pixels: on the way in (`ahead`) and afterwards (`behind`). `at`: where it settles, 1 being the edge.
 */
export function createDefocus(el: HTMLElement, day: boolean, tint: number, lean: { ahead: [number, number]; behind: [number, number] }, at: [number, number]) {
  const head = el.querySelector<HTMLElement>("h3")!, size = parseFloat(getComputedStyle(head).fontSize), pad = Math.round(size * ROOM);
  const w = head.offsetWidth + pad * 2, h = head.offsetHeight + pad * 2, letters = read(head);
  const small = [...el.querySelectorAll<HTMLElement>("p, ul")];
  const ink = getComputedStyle(head).color.match(/\d+/g)!.map(Number), glow = day ? ink : hex(GLOW[tint % GLOW.length]);

  // Each depth twice: what is still coming has a magenta edge, what has been read a greenish one. By day there is none.
  const ahead: HTMLCanvasElement[] = [], behind: HTMLCanvasElement[] = [], fringe = day ? 0 : FRINGE;
  const paint = (depth: number) => {
    const { r: wide, scale } = DEPTHS[depth], r = ((wide * size) / 60) * scale;
    // It takes on the light of its period little by little.
    const color = ink.slice(0, 3).map((v, i) => mix(v, glow[i], [0, 0.45, 0.9, 1][depth]));
    const picture = (side: HTMLCanvasElement[], paint: (c: CanvasRenderingContext2D) => void) => {
      const view = sheet(w * scale, h * scale, paint, { willReadFrequently: true });
      view.className = "defocus";
      view.ariaHidden = "true";
      view.style.cssText = `position:absolute;left:${head.offsetLeft - pad}px;top:${head.offsetTop - pad}px;width:${w}px;height:${h}px;max-width:none;pointer-events:none;opacity:0`;
      el.append(view);
      side.push(view);
    };
    let outer: Float32Array, inner: Float32Array, d: ImageData;
    picture(ahead, (c) => {
      const { width: W, height: H } = c.canvas;
      c.scale(scale, scale);
      c.textBaseline = "middle";
      for (const l of letters) write(c, l, l.x + pad, l.y + pad);
      d = c.getImageData(0, 0, W, H);
      const light = new Float32Array(W * H);
      // Thin strokes lose their light as they spread. A little more exposure keeps them there.
      const gain = [1.05, 1.25, 1.6, 2.1][depth];
      for (let i = 0; i < light.length; i++) light[i] = (d.data[i * 4 + 3] / 255) * gain;
      // Here and there a letter throws more light than the rest, and the disc it goes into can be made out. Never in a row.
      let free = -Infinity;
      if (!day && depth) letters.forEach((l, i) => {
        const x = l.x + pad + l.w * 0.25, y = l.y + pad + size * (seeded(i * 3 + tint) - 0.4) * 0.36;
        if (seeded(i * 7 + tint * 13 + 1) > (l.bold ? 0.45 : 0.2) || x - free < (r / scale) * 1.6) return;
        free = x;
        light[Math.round(y * scale) * W + Math.round(x * scale)] += Math.PI * r * r * (0.09 + 0.2 * seeded(i * 11 + 4)) * [0, 0.8, 1, 0.6][depth];
      });
      outer = spread(light, W, H, r * (1 + fringe), at);
      // Capped by the wider one, so the colors differ at the edge only: a smaller disc is brighter in the middle of a thin
      // stroke, which tinted all of it.
      inner = fringe ? spread(light, W, H, r * (1 - fringe), at).map((v, i) => Math.min(v, outer[i])) : outer;
      develop(c, outer, inner, outer, lean.ahead);
    });
    picture(behind, (c) => develop(c, inner, outer, outer.map((v, i) => (v + inner[i]) / 2), lean.behind));

    /** The three colors of the light, red and blue set apart, in the color of its period. */
    function develop(c: CanvasRenderingContext2D, r0: Float32Array, green0: Float32Array, b0: Float32Array, [lx, ly]: [number, number]) {
      // Not on the nearly sharp ones: the strokes there are so thin that all of each one would change color, not its edge.
      const { width: W, height: H } = c.canvas, apart = day || depth < 2 ? 0 : scale / 2;
      const reds = apart ? shift(r0, W, H, lx * apart, ly * apart) : r0, blues = apart ? shift(b0, W, H, -lx * apart, -ly * apart) : b0;
      for (let i = 0; i < green0.length; i++) {
        const red = reds[i], green = green0[i], blue = blues[i], most = Math.max(red, green, blue);
        if (most <= 0.002) {
          d.data[i * 4 + 3] = 0;
          continue;
        }
        d.data[i * 4] = (color[0] * red) / most;
        d.data[i * 4 + 1] = (color[1] * green) / most;
        d.data[i * 4 + 2] = (color[2] * blue) / most;
        d.data[i * 4 + 3] = Math.min(1, most) * 255;
      }
      c.putImageData(d, 0, 0);
    }
  };

  return {
    get ready() {
      return behind.length === DEPTHS.length;
    },
    /** The pictures, and where they lie on the moment, for the glass at the end (gl/glass.ts). By then all of it was read. */
    views: behind,
    head,
    pad,
    w,
    h,
    /** Draws the next picture. All of them are too much work for a single frame. */
    draw: () => paint(behind.length),
    /** `k`: 0 is sharp, 4 is the furthest out of focus. `print`: how much of the small print is there. `coming`: not read yet. */
    to(k: number, print: number, coming: boolean) {
      for (const e of small) e.style.opacity = print < 1 ? print.toFixed(3) : "";
      // Until all of them are there the headline stays as it is.
      if (behind.length < DEPTHS.length) return;
      // The first picture is under the headline before it goes, so nothing dims on the way.
      head.style.opacity = k ? clamp(1.6 - 1.6 * k).toFixed(3) : "";
      for (const side of [ahead, behind]) side.forEach((v, i) => {
        const on = (side === ahead) !== coming ? 0 : i ? clamp(1 - Math.abs(k - i - 1)) : Math.min(1, k * 1.6) * clamp(2 - k);
        v.style.opacity = on.toFixed(3);
        v.style.visibility = on ? "" : "hidden";
      });
    },
  };
}
