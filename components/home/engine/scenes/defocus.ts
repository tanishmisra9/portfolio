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

/** `el`: a moment, standing flat. */
export function createDefocus(el: HTMLElement, day: boolean, tint: number) {
  const head = el.querySelector<HTMLElement>("h3")!, size = parseFloat(getComputedStyle(head).fontSize), pad = Math.round(size * ROOM);
  const w = head.offsetWidth + pad * 2, h = head.offsetHeight + pad * 2, letters = read(head);
  const small = [...el.querySelectorAll<HTMLElement>("p, ul")];
  const ink = getComputedStyle(head).color.match(/\d+/g)!.map(Number), glow = day ? ink : hex(GLOW[tint % GLOW.length]);

  const views: HTMLCanvasElement[] = [];
  const paint = (depth: number) => {
    const { r: wide, scale } = DEPTHS[depth], r = ((wide * size) / 60) * scale;
    // It takes on the light of its period little by little.
    const color = ink.slice(0, 3).map((v, i) => mix(v, glow[i], [0, 0.45, 0.9, 1][depth]));
    const view = sheet(w * scale, h * scale, (c) => {
      const { width: W, height: H } = c.canvas;
      c.scale(scale, scale);
      c.textBaseline = "middle";
      for (const l of letters) {
        c.font = l.font;
        // "middle" is the middle of the em box, the line's is a little higher in Poppins.
        const m = c.measureText(l.text);
        c.fillText(l.text, l.x + pad, l.y + pad + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2);
      }
      const d = c.getImageData(0, 0, W, H), light = new Float32Array(W * H);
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
      // Red focuses a touch behind blue, so the edge of the light has the faintest color to it.
      const seen = day || !depth ? [spread(light, W, H, r)] : [1.03, 1, 0.97].map((k) => spread(light, W, H, r * k));
      for (let i = 0; i < light.length; i++) {
        const red = seen[0][i], green = seen.length > 1 ? seen[1][i] : red, blue = seen.length > 1 ? seen[2][i] : red, most = Math.max(red, green, blue);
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
    }, { willReadFrequently: true });
    view.className = "defocus";
    view.ariaHidden = "true";
    view.style.cssText = `position:absolute;left:${head.offsetLeft - pad}px;top:${head.offsetTop - pad}px;width:${w}px;height:${h}px;max-width:none;pointer-events:none;opacity:0`;
    el.append(view);
    views.push(view);
  };

  return {
    get ready() {
      return views.length === DEPTHS.length;
    },
    /** The pictures, and where they lie on the moment, for the glass at the end (gl/glass.ts). */
    views,
    head,
    pad,
    w,
    h,
    /** Draws the next picture. All of them are too much work for a single frame. */
    draw: () => paint(views.length),
    /** `k`: 0 is sharp, 4 is the furthest out of focus. `print`: how much of the small print is there. */
    to(k: number, print: number) {
      for (const e of small) e.style.opacity = print < 1 ? print.toFixed(3) : "";
      // Until all of them are there the headline stays as it is.
      if (views.length < DEPTHS.length) return;
      // The first picture is under the headline before it goes, so nothing dims on the way.
      head.style.opacity = k ? clamp(1.6 - 1.6 * k).toFixed(3) : "";
      views.forEach((v, i) => {
        const on = i ? clamp(1 - Math.abs(k - i - 1)) : Math.min(1, k * 1.6) * clamp(2 - k);
        v.style.opacity = on.toFixed(3);
        v.style.visibility = on ? "" : "hidden";
      });
    },
  };
}
