import { clamp, mix, part, smooth } from "../math";
import type { Stage } from "../stage";
import { depth, poured, Z } from "../timeline";

/** Points along the surface of the coffee, each on a spring. */
export const SURFACE_POINTS = 40;

/** What the shader needs to draw it. Heights are in screens. */
export interface LiquidLook {
  /** Where the surface is. Below 0 it is above the top of the page. */
  top: number;
  depth: number;
  /** 1 while the surface is on the page. */
  surface: number;
  /** Where one shade gives way to the next. */
  shades: [number, number, number, number];
  heights: Float32Array<ArrayBuffer>;
}

/** Where the surface stands for a given amount of coffee, and the other way round. */
export const surfaceAt = (amount: number) => 1.16 - 1.62 * smooth(part(amount, -0.12, 1.02));
const amountAt = (y: number) => {
  const v = clamp((1.16 - y) / 1.62);
  return -0.12 + 1.14 * (0.5 - Math.sin(Math.asin(1 - 2 * v) / 3));
};

/**
 * The coffee as a real surface: a row of springs that the scroll pushes up, so it heaves, sloshes and settles. Going up it
 * follows the scroll. On the way back up the page it simply drains, in step with the scroll: that is `homeward`.
 */
export function createLiquid(s: Stage) {
  const speeds = new Float32Array(SURFACE_POINTS);
  let waited = 0;
  const me = {
    /** How much has been poured, in screens of scroll, and how fast that is changing. */
    amount: 0,
    v: 0,
    heights: new Float32Array(SURFACE_POINTS),
    homeward: false,
    /** How much there was when you turned around. */
    cap: 0,
    get top() {
      return surfaceAt(me.amount);
    },
    /** The surface at `x` (0 to 1 across), in screens from the top. */
    level(x: number) {
      const i = clamp(x) * (SURFACE_POINTS - 1), n = Math.min(SURFACE_POINTS - 2, Math.floor(i)), X = (x * s.W) / s.H;
      return me.top + mix(me.heights[n], me.heights[n + 1], i - n) * clamp(s.W / s.H, 0.5, 1) + 0.009 * Math.sin(X * 6 + s.time * 1.3) + 0.005 * Math.sin(X * 13 - s.time * 1.9);
    },
    drained: () => part(s.r, s.tl.toR(Z.lean[0]), s.tl.coffeeLine),
    /** `iceReady`: the ice has landed. It waits for that, but not for ever, and not once the headline in the coffee is due. Returns true when it had to jump. */
    step(dt: number, iceReady: boolean): boolean {
      let to = me.homeward ? Math.min(me.cap, amountAt(mix(1.16, -0.46, me.drained()))) : poured(s.u);
      const ready = me.homeward || iceReady;
      waited = ready || to <= 0 ? 0 : waited + dt;
      if (!s.still && !ready && me.amount < 0.05 && waited < 2.7 && to < 0.3) to = 0;
      if (s.still || Math.abs(to - me.amount) > 1.6) {
        me.amount = to;
        me.v = 0;
        if (s.still) me.heights.fill(0);
        return true;
      }
      // It has weight: it lags the scroll a little, then carries on past it.
      const before = me.top;
      me.v += ((to - me.amount) * 60 - me.v * 10) * dt;
      if (me.amount < 1.1 && !me.homeward) me.v = Math.min(me.v, 1.5);
      me.amount += me.v * dt;
      const up = clamp((before - me.top) / dt, -2.4, 2.4), h = me.heights, d = dt / 2;
      for (let n = 0; n < 2; n++) {
        for (let i = 0; i < SURFACE_POINTS; i++) {
          const x = i / (SURFACE_POINTS - 1), l = h[Math.max(0, i - 1)], r = h[Math.min(SURFACE_POINTS - 1, i + 1)];
          speeds[i] += (-34 * h[i] + 820 * (l + r - 2 * h[i]) - 2.1 * speeds[i] - up * (1.9 * Math.sin(x * 5.2 + s.time * 1.5 + 0.6) + 1.2 * Math.sin(x * 10.7 - s.time * 2.1))) * d;
        }
        for (let i = 0; i < SURFACE_POINTS; i++) h[i] = clamp(h[i] + speeds[i] * d, -0.14, 0.14);
      }
      return false;
    },
    empty() {
      me.amount = me.v = 0;
      me.heights.fill(0);
      speeds.fill(0);
    },
    /** How deep you are now, in screens. */
    here: () => depth(poured(s.u)),
  };
  return me;
}
export type Liquid = ReturnType<typeof createLiquid>;
