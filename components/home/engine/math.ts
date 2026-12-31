/** Small helpers shared by every scene. Pure: `npm run check:home` runs them in Node, so no `@/` imports here. */

export const TAU = Math.PI * 2;

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** How far `x` is on its way from `a` to `b`, 0 to 1. */
export const part = (x: number, a: number, b: number) => clamp((x - a) / (b - a));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const smooth = (t: number) => t * t * (3 - 2 * t);
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** Arrives a little too far, then settles. */
export const overshoot = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
/** Starts and ends softly, one speed in between. `a` is the length of each soft end. */
export const glide = (t: number, a = 0.22) =>
  t < a ? (t * t) / (2 * a * (1 - a)) : t > 1 - a ? 1 - (1 - t) ** 2 / (2 * a * (1 - a)) : (t - a / 2) / (1 - a);

/** Share of the way to the target covered in `dt` seconds. Unlike a fixed share per frame, it is the same at 60 and 120 Hz. */
export const follow = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);

/** A fixed "random" number, 0 to 1, for each index: the same on every visit and on the way back up. */
export const seeded = (i: number) => {
  const s = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

export type RGB = [number, number, number];
export const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
export const mixRgb = (a: RGB, b: RGB, t: number) => `rgb(${a.map((v, i) => Math.round(mix(v, b[i], t))).join(",")})`;
export const rgba = (h: string, a: number) => `rgba(${hex(h).join(",")},${a})`;
/** A hex color as the 0 to 1 numbers a shader takes. */
export const unit = (h: string): RGB => hex(h).map((v) => v / 255) as RGB;
/** 0 before `x` = 0 and `x` after it, without a corner: it sets off `soft` early and is up to speed `soft` late. */
export const setOff = (x: number, soft: number) => (x <= -soft ? 0 : x < soft ? (x + soft) ** 2 / (4 * soft) : x);
