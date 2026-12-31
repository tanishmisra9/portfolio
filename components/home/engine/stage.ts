import type { Palette } from "./palette";
import type { Timeline } from "./timeline";

export type Ctx = CanvasRenderingContext2D;

/** What every scene can see: the size of the page, the clock, where the reader is, and the canvases. */
export interface Stage {
  root: HTMLElement;
  /** The part marked `data-el="name"` in the markup. */
  el(name: string): HTMLElement;
  /** Width, and the height scenes are laid out in: the smallest the window gets (100svh). */
  W: number;
  H: number;
  /** The height that is painted. On a phone it reaches under the address bar, so nothing shows when the bar goes away. */
  V: number;
  dpr: number;
  wide: boolean;
  /** Height of the menu bar. */
  nav: number;
  /** The size drawn objects are measured in: the width, unless the window is very low. */
  unit: number;
  /** Left and right margin of a scene, and of the column the rest of the site is set in. Both from home.css. */
  edge: number;
  col: number;
  look: Palette;
  /** Reduced motion: everything is shown at rest, and scrolling steps from one resting place to the next. */
  still: boolean;
  /** Seconds, for things that move by themselves. Stands still with reduced motion. */
  time: number;
  /** Scroll in screens, eased. Then scene time, F1 time, and how far `r` moved since the last frame. See timeline.ts. */
  r: number;
  u: number;
  f: number;
  dr: number;
  tl: Timeline;
  /** Finger or mouse, on the stage. */
  pointer: { x: number; y: number } | null;
  /** Font families for canvas text. */
  sans: string;
  /** Under the text, over the 3D, and in front of the coffee line. */
  back: Ctx;
  mid: Ctx;
  front: Ctx;
  /** There is a working 3D context. */
  deep: boolean;
  /** The camera of "How I got here" is loaded too. */
  lens: boolean;
  /** Ask for a frame. */
  kick(): void;
}

/** Off-screen parts are transparent, never `visibility: hidden`: screen readers and the Tab key still reach them. */
export function show(el: HTMLElement, on: boolean): boolean {
  if (el.hasAttribute("data-off") === on) el.toggleAttribute("data-off", !on);
  return on;
}

export function wipe(s: Stage, c: Ctx) {
  c.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
  c.clearRect(0, 0, s.W, s.V);
}

export function box(c: Ctx, x: number, y: number, w: number, h: number, r: number | number[]) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/** A canvas nobody sees, for things drawn once and stamped often. */
export function sheet(w: number, h: number, draw: (c: Ctx) => void, options?: CanvasRenderingContext2DSettings): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  const c = canvas.getContext("2d", options);
  if (!c) throw new Error("no 2D canvas");
  draw(c);
  return canvas;
}

/** Distance of an element from the top of `within`, before any transform. */
export function topIn(el: HTMLElement, within: HTMLElement): number {
  let y = 0;
  for (let e: HTMLElement | null = el; e && e !== within; e = e.offsetParent as HTMLElement | null) y += e.offsetTop;
  return y;
}

/** Shrinks a single line until it fits `room`. The size in the stylesheet is the largest it gets. */
export function fitLine(el: HTMLElement, room: number) {
  el.style.fontSize = "";
  const range = document.createRange();
  range.selectNodeContents(el);
  const w = range.getBoundingClientRect().width;
  if (w > room) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * room) / w}px`;
}
