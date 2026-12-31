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
/** Room around the text for the light to spill into, in headline sizes. */
const ROOM = 1.7;
/**
 * What a lens does: the light of every point goes evenly into a disc, a little more of it to the edge. In real numbers, not
 * by stamping on a canvas: there each faint layer is rounded, and hundreds of them turn into stripes and wrong colors.
 */
function spread(from: Float32Array, w: number, h: number, radius: number): Float32Array {
  const out = new Float32Array(w * h), sums = new Float32Array((w + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0, i = y * (w + 1), sum = 0; x < w; x++) sums[i + x + 1] = sum += from[y * w + x];
  for (const [r, part] of [[radius, 1.3], [radius * 0.85, -0.3]]) {
    const rows = Math.ceil(r), spans: number[] = [];
    let area = 0;
    for (let v = -rows; v <= rows; v++) area += 2 * (spans[v + rows] = Math.sqrt(Math.max(0, r * r - v * v)));
    for (let v = -rows; v <= rows; v++) {
      // The ends of a row count for the part of a pixel they cover, or a small disc has corners.
      const span = spans[v + rows], whole = Math.floor(span), rest = span - whole, k = part / area;
      if (!span) continue;
      for (let y = Math.max(0, -v); y < Math.min(h, h - v); y++) {
        const row = (y + v) * (w + 1), line = (y + v) * w, to = y * w;
        for (let x = 0; x < w; x++) {
          const a = Math.max(0, x - whole), b = Math.min(w, x + whole + 1);
          out[to + x] += k * (sums[row + b] - sums[row + a] + rest * ((a ? from[line + a - 1] : 0) + (b < w ? from[line + b] : 0)));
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

interface Letter { text: string; x: number; y: number; w: number; font: string; bold: boolean }

/** Where every letter is, in the headline's own pixels. */
function read(el: HTMLElement): Letter[] {
  const base = el.getBoundingClientRect(), out: Letter[] = [], range = document.createRange();
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const style = getComputedStyle(node.parentElement!), bold = Number(style.fontWeight) > 600;
    // Letter by letter: they are set tighter than the font has them, and not every browser can do that on a canvas.
    for (const m of (node.textContent ?? "").matchAll(/\S/g)) {
      range.setStart(node, m.index);
      range.setEnd(node, m.index + 1);
      const b = range.getBoundingClientRect();
      out.push({ text: m[0], x: b.left - base.left, y: b.top + b.height / 2 - base.top, w: b.width, font: `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`, bold });
    }
  }
  return out;
}

/**
 * `el`: a moment, standing flat. `lean`: how far red stands apart from blue where it hangs, outwards from the middle of the
 * window, in its own pixels: on the way in (`ahead`) and afterwards (`behind`).
 */
export function createDefocus(el: HTMLElement, day: boolean, tint: number, lean: { ahead: [number, number]; behind: [number, number] }) {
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
      for (const l of letters) {
        c.font = l.font;
        // "middle" is the middle of the em box, the line's is a little higher in Poppins.
        const m = c.measureText(l.text);
        c.fillText(l.text, l.x + pad, l.y + pad + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
      }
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
        light[Math.round(y * scale) * W + Math.round(x * scale)] += Math.PI * r * r * (0.07 + 0.17 * seeded(i * 11 + 4)) * [0, 1, 1, 0.4][depth];
      });
      outer = spread(light, W, H, r * (1 + fringe));
      // Capped by the wider one, so the colors differ at the edge only: a smaller disc is brighter in the middle of a thin
      // stroke, which tinted all of it.
      inner = fringe ? spread(light, W, H, r * (1 - fringe)).map((v, i) => Math.min(v, outer[i])) : outer;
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
