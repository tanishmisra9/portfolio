import { clamp, easeOut, part, setOff, smooth } from "../math";
import type { Drive } from "../drive";
import { raise } from "../reveal";
import { show, type Stage } from "../stage";
import { F, STORY_AT, WALL, Z } from "../timeline";
import type { Liquid } from "./liquid";

/** 1 once a block, from y down to y+h, has all come up over the bottom edge. It leaves as it is, with the scroll. With reduced
 *  motion nothing scrolls it away, so there it is gone once it reaches the menu. */
export const risen = (s: Stage, y: number, h: number) =>
  smooth(part(s.H - 8 - y - h, 0, s.H * 0.07)) * (s.still ? smooth(part(y - s.nav, 0, s.H * 0.05)) : 1);

/**
 * Figures arrive the way sentences do: each digit fades in and rises a little, left to right. The scroll starts it and the
 * clock finishes it, so a figure never stops halfway.
 */
export function createFigure(s: Stage, el: HTMLElement) {
  const digits = [...el.querySelectorAll<HTMLElement>("[data-digit]")];
  const set = () => digits.forEach((d, i) => {
    const from = (i / digits.length) * 0.5;
    raise(d, easeOut(part(me.k, from, from + 0.5)), 0.3);
  });
  const me = {
    k: 0,
    to: 0,
    /** `seen`: how visible its block is. */
    show(seen: number, backwards: boolean) {
      me.to = seen > 0.12 ? 1 : 0;
      const before = me.k;
      if (s.still || backwards) me.k = me.to;
      else if (seen < 0.01) me.k = 0;
      if (before !== me.k) set();
    },
    step(dt: number): boolean {
      if (me.k >= me.to) return false;
      me.k = Math.min(1, me.k + dt / 0.8);
      set();
      return true;
    },
  };
  set();
  return me;
}
export type Figure = ReturnType<typeof createFigure>;

/**
 * Telogify. The car wipes FORMULA ONE off the floor as it leaves: the letters go above its rear wing, the name is already
 * there below it. From then on it is one tall page that scrolls, and it leaves with the floor.
 */
export function createTelogify(s: Stage, drive: Drive, liquid: Liquid) {
  const intro = s.el("telogify"), before = s.el("telogify-before"), name = s.el("telogify-name"), line = s.el("telogify-line");
  const season = s.el("season"), parts = [...s.el("season-page").children] as HTMLElement[], source = parts.length - 1;
  /** The words of each quote, and how much faster than the page each part goes by: they hang at different depths. */
  const said = parts.map((el) => [...el.querySelectorAll<HTMLElement>("[data-word]")]), PACE = [0, 0, 0.16, 0.05, 0.2, 0];
  const words = [...line.querySelectorAll<HTMLElement>("[data-word]")];
  /** Without motion a part shows only whole, or in the middle of the window if it is taller than that. */
  const whole = (y: number, h: number) => Number((y >= s.nav && y + h <= s.H) || Math.abs(y + h / 2 - (s.nav + s.H) / 2) < s.H * 0.02);
  let tops: number[] = [], heights: number[] = [], long = 0, introTops: number[] = [];

  return {
    /** Returns how far it all scrolls after the name, in screens. */
    layout(): number {
      const { W, H, wide, edge, nav } = s, room = W - 2 * edge;
      name.style.fontSize = "100px";
      name.style.fontSize = `${Math.min((100 * room * (wide ? 0.82 : 0.88)) / name.offsetWidth, H * 0.35)}px`;
      // The name's g and y hang below its box.
      const gap = Math.max(14, H * 0.024) + name.offsetHeight * 0.15, small = before.offsetHeight * 1.02, y = nav + small + (H - nav - small - name.offsetHeight - gap - line.offsetHeight) * (wide ? 0.46 : 0.24);
      introTops = [y - small, y, y + name.offsetHeight + gap];
      [before, name, line].forEach((el, i) => (el.style.top = `${introTops[i]}px`));

      heights = parts.map((el) => el.offsetHeight);
      // Each has room around it, and its small heading stays close.
      const gapped = (i: number) => H * (i ? (wide ? 0.15 : 0.1) : 0.035);
      tops = heights.map((_, i) => nav + H * 0.05 + heights.slice(0, i).reduce((sum, h, j) => sum + h + gapped(j), 0));
      // It ends with the links at the bottom of the window.
      long = STORY_AT.length + Math.max(0, (tops[source] + heights[source]) / H - 0.96);
      parts.forEach((el, i) => (el.style.top = `${tops[i]}px`));
      return long;
    },
    /** Where each quote is in the middle of the window, in screens after the name. */
    reads: () => parts.flatMap((_, i) => {
      if (!i || i >= source) return [];
      // The first one with its small heading, if both fit.
      const end = tops[i] + heights[i], from = i === 1 && end - tops[0] <= s.H - s.nav ? tops[0] : tops[i];
      return [STORY_AT.length + Math.max(0, (from + end - s.nav - s.H) / 2 / s.H)];
    }),
    draw() {
      const { f, u, r, H, still } = s, gone = part(u, ...Z.lean), on = f > F.go[0] && (gone < 1 || (liquid.homeward && u < 6.7)), up = part(f, ...F.up);
      if (show(intro, on && up < 1)) {
        const wiped = (s.deep ? drive.wake : part(f, ...F.go) * 1.6) * 100;
        // Measured from the bottom of the layout, which is above the bottom of the stage on a phone.
        const at = (v: number) => `calc(${(s.V - H).toFixed(0)}px + ${((v / 100) * H).toFixed(1)}px)`;
        intro.style.maskImage = wiped < 158 ? `linear-gradient(to top,#000 ${at(wiped - 58)},rgba(0,0,0,.5) ${at(wiped - 34)},transparent ${at(wiped - 10)})` : "";
        // Without a jolt out of the rest it was read at.
        const moved = still ? up : setOff(f - F.up[0], 0.12) / (F.up[1] - F.up[0]);
        for (const el of [before, name, line]) el.style.transform = `translateY(${-moved * H}px)`;
        words.forEach((w, i) => raise(w, still ? 1 : easeOut(part(f, F.go[0] + 0.62 + i * 0.045, F.go[0] + 0.92 + i * 0.045)), 0.42));
      }
      /* Then how it works, on a lap (lap.ts), and after it what people said. That leaves with the scroll, never stopping, and the
         ice lands in the room it leaves. When the coffee drains on the way back, each part rises again once the surface has gone
         past it. */
      const past = r - s.tl.toR(Z.lean[0]), off = (r - F.up[1] - WALL - STORY_AT.length) * H;
      if (!show(season, on && off > -H * 1.05)) return;
      const drains = liquid.homeward && liquid.cap >= 0.6, surface = liquid.top * H;
      parts.forEach((el, i) => {
        const h = heights[i], flat = tops[i] - off, y = flat + (still ? 0 : clamp(flat / H - 0.35, -1, 1) * (PACE[i] ?? 0) * H);
        const lost = past <= 0 ? 0 : drains ? 1 - smooth(part(surface - (y + h), 0, H * 0.16)) : smooth(part(gone, 0.88, 1));
        show(el, lost <= 0.99 && y <= 1.02 * H && y >= -h);
        el.style.opacity = String((1 - lost) * (still ? (i ? whole(y, h) : Number(y >= s.nav) * whole(tops[1] - off, heights[1])) : smooth(part(H - y, 0, Math.min(h, H * 0.4)))));
        el.style.transform = still ? "" : `translateY(${(y - flat - lost * 0.045 * H).toFixed(1)}px)`;
        // Said one word after the other, by the scroll.
        said[i].forEach((w, j) => raise(w, still ? 1 : easeOut(part(H * 0.9 - y, j * H * 0.011, j * H * 0.011 + H * 0.22)), 0.42));
      });
      season.style.transform = `translateY(${(-off).toFixed(1)}px)`;
    },
  };
}
export type TelogifyScene = ReturnType<typeof createTelogify>;
