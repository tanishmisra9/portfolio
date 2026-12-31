import { easeOut, part, setOff, smooth } from "../math";
import type { Drive } from "../drive";
import { raise } from "../reveal";
import { fitLine, show, type Stage } from "../stage";
import { F, WALL, Z } from "../timeline";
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
  const words = [...line.querySelectorAll<HTMLElement>("[data-word]")];
  const figures = parts.slice(1, source).map((el) => createFigure(s, el));
  let tops: number[] = [], heights: number[] = [], long = 0, introTops: number[] = [];

  return {
    figures,
    /** Returns how far the season's figures scroll, in screens. */
    layout(): number {
      const { W, H, wide, edge, nav } = s, room = W - 2 * edge;
      name.style.fontSize = "100px";
      name.style.fontSize = `${Math.min((100 * room * (wide ? 0.82 : 0.88)) / name.offsetWidth, H * 0.35)}px`;
      // The name's g and y hang below its box.
      const gap = Math.max(14, H * 0.024) + name.offsetHeight * 0.15, small = before.offsetHeight * 1.02, y = nav + small + (H - nav - small - name.offsetHeight - gap - line.offsetHeight) * (wide ? 0.46 : 0.24);
      introTops = [y - small, y, y + name.offsetHeight + gap];
      [before, name, line].forEach((el, i) => (el.style.top = `${introTops[i]}px`));

      for (const el of parts.slice(1, source)) fitLine(el.children[1] as HTMLElement, room);
      heights = parts.map((el) => el.offsetHeight);
      const step = heights[1] / H + (wide ? 0.05 : 0.13), first = Math.max(0.27, (nav + heights[0]) / H + 0.065);
      long = first + (source - 1) * step + (wide ? 0.03 : 0) + heights[source] / H - 0.96;
      tops = parts.map((_, i) => (i < 1 ? nav + H * 0.025 : i < source ? (first + (i - 1) * step) * H : (long + 0.96) * H - heights[i]));
      parts.forEach((el, i) => (el.style.top = `${tops[i]}px`));
      return long;
    },
    /** `backwards`: the reader is scrolling up. */
    draw(backwards: boolean) {
      const { f, u, r, H, nav, wide, still } = s, gone = part(u, ...Z.lean), on = f > F.go[0] && (gone < 1 || (liquid.homeward && u < 6.7)), up = part(f, ...F.up);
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
      /* The season in a few figures. They pass at the speed of the scroll while their digits come in, the name of each one a
         little behind. They leave with the scroll, never stopping, and the ice lands in the room they leave. When the coffee drains on the
         way back, each one rises again once the surface has gone past it. */
      if (!show(season, on && up > 0)) return;
      const past = r - s.tl.toR(Z.lean[0]), off = Math.max(0, r - F.up[1] - WALL) * H;
      // On a phone the figures set off a little faster, so no empty screen passes between them and the sentence.
      const from = (1 - up - (wide || still ? 0 : 0.95 * up * (1 - up) ** 2)) * (H - nav + 12), drains = liquid.homeward && liquid.cap >= 0.6, surface = liquid.top * H;
      parts.forEach((el, i) => {
        const y = tops[i] + from - off, h = heights[i], fact = i > 0 && i < source;
        const lost = past <= 0 ? 0 : drains ? 1 - smooth(part(surface - (tops[i] + h - off), 0, H * 0.16)) : smooth(part(gone, 0.88, 1));
        show(el, lost <= 0.99 && y <= 1.02 * H && y >= -h);
        const seen = risen(s, y, h);
        el.style.opacity = String((1 - lost) * (i === source ? smooth(part(H - 8 - y - h, 0, H * 0.018)) : seen));
        el.style.transform = still ? "" : `translateY(${(-lost * 0.045 * H).toFixed(1)}px)`;
        if (!fact || y >= 1.1 * H || y <= -0.4 * H) return;
        figures[i - 1].show(seen, backwards);
        (el.children[1] as HTMLElement).style.transform = still ? "" : `translateY(${(Math.max(-0.02 * H, y - 0.36 * H) * 0.04).toFixed(1)}px)`;
      });
      season.style.transform = `translateY(${(from - off).toFixed(1)}px)`;
    },
    /** How long the figures are, in screens. */
    get long() {
      return long;
    },
  };
}
export type TelogifyScene = ReturnType<typeof createTelogify>;
