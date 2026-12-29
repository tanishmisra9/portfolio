import { clamp, hex, mixRgb, part, smooth } from "../math";
import { createArrival, type Arrival } from "../reveal";
import { topIn, type Stage } from "../stage";
import type { SheetId } from "../timeline";
import { createMemory } from "./memory";

const IDS: SheetId[] = ["projects", "journey"];

interface Sheet {
  id: SheetId;
  el: HTMLElement;
  inner: HTMLElement;
  top: number;
  curve: number;
  covered: number;
}
interface Entry {
  el: HTMLElement;
  sheet: Sheet;
  top: number;
  arrival: Arrival;
}

/** How much of its sheet's way up is left when a line has arrived, for a line that ends up at height `at` (in screens):
    the heading first, then each entry in turn, the last ones as the sheet lands. */
const landing = (at: number) => (at < 0.7 ? (0.3 * (0.7 - at)) / 0.6 : 0.7 - at);

/**
 * Projects, then "How I got here": the still part of the page. It is ordinary markup in the document, laid over
 * the stage, so the browser scrolls it like any other page. Here it is only measured, so the timeline leaves it exactly the
 * room it needs, and its edges and lines are eased in.
 */
export function createSheets(s: Stage, hero: Parameters<typeof createMemory>[2]) {
  const root = s.el("index"), lip = s.el("index-lip");
  // Not known yet: the engine before this one may have left a sheet faded back.
  const sheets: Sheet[] = IDS.flatMap((id) => {
    const el = root.querySelector<HTMLElement>(`[data-sheet="${id}"]`);
    return el ? [{ id, el, inner: el.querySelector<HTMLElement>(":scope > .inner")!, top: 0, curve: NaN, covered: NaN }] : [];
  });
  const entries: Entry[] = sheets.flatMap((sheet) =>
    [...sheet.el.querySelectorAll<HTMLElement>("h2,[data-entry]")].map((el) => {
      const big = el.matches("h2") ? [el] : [...el.querySelectorAll<HTMLElement>(".date,h3")];
      return { el, sheet, top: 0, arrival: createArrival(s, big, [...el.querySelectorAll<HTMLElement>("p:not(.date)")]) };
    }),
  );
  let end = 0, left = NaN;
  const memory = createMemory(s, root, hero);
  // "How I got here": where each period begins inside its sheet.
  const bands = [...root.querySelectorAll<HTMLElement>("[data-era]")].map((el) => ({ el, tint: Number(el.dataset.era), top: 0 }));

  return {
    sheets,
    entries,
    /** Everything the timeline needs to know, in screens. */
    layout() {
      // First: it decides how tall the second sheet is.
      memory.layout();
      for (const e of entries) e.top = topIn(e.el, root);
      for (const o of sheets) o.top = o.el.offsetTop;
      for (const b of bands) b.top = topIn(b.el, b.el.closest<HTMLElement>("[data-sheet]")!);
      left = NaN;
      end = memory.shotLength ? 0 : lip.offsetHeight / s.H;
      const at = Object.fromEntries(IDS.map((id) => [id, (sheets.find((o) => o.id === id)?.top ?? 0) / s.H])) as Record<SheetId, number>;
      // At the end of the story the photos come up behind it, so its last screen is theirs too.
      return { length: (root.offsetHeight - (memory.shotLength ? s.V : 0)) / s.H, at, shot: memory.shotLength };
    },
    /** The scroll position that shows a moment of the story, for the keyboard. */
    stopAt: memory.stopAt,
    get shot() {
      return memory.shot;
    },
    view: memory.view,
    dark: memory.dark,
    /** Where the story's view comes to stand, in screens from the top of the index. */
    get from() {
      return memory.from;
    },
    place(top: number) {
      root.style.top = `${top}px`;
    },
    /** The curve at the bottom, in screens. */
    get lip() {
      return end;
    },
    /** How much of it the menu needs, 0 to 1. */
    get veil() {
      return memory.veil;
    },
    /** The color of the sheet that is `y` pixels down the screen. */
    behind(y: number): string {
      const at = (o: Sheet) => (s.tl.index.full - s.r) * s.H + o.top;
      let o = sheets[0];
      for (const next of sheets) if (at(next) < y) o = next;
      if (o?.id !== "journey") return s.look.projects;
      if (memory.color) return memory.color;
      // The same bands as in home.css: each fades in from the one before over its first 120px.
      const colors = s.look.sky, d = y - at(o);
      let i = 0;
      while (i < bands.length - 1 && bands[i + 1].top <= d) i++;
      return i ? mixRgb(hex(colors[bands[i - 1].tint]), hex(colors[bands[i].tint]), clamp((d - bands[i].top) / 120)) : colors[0];
    },
    draw() {
      const { H, W, still, tl } = s, r = clamp(s.r, tl.index.full - s.V / H, tl.index.end + 1.2), y0 = (tl.index.full - r) * H;
      // Once more after leaving, however far a jump went, or the camera and its links would stay as they were.
      if (r !== s.r && r === left) return;
      left = r === s.r ? NaN : r;
      for (const [i, o] of sheets.entries()) {
        // The curved top edge of each sheet flattens as it reaches the top of the screen.
        const q = part((y0 + o.top) / H, 0, 1), curve = still || q <= 0 || (q >= 1 && !o.curve) ? 0 : Math.round(q * Math.min(H * 0.09, W * 0.16));
        if (curve !== o.curve) {
          o.curve = curve;
          o.el.style.borderRadius = curve ? `50% 50% 0 0 / ${curve}px ${curve}px 0 0` : "";
        }
        // What you have read slows down and fades back while the next sheet rises over it.
        const next = sheets[i + 1];
        if (!next) continue;
        const covered = still ? 0 : part(H - (y0 + next.top), H * 0.26, H);
        if (covered === o.covered) continue;
        o.covered = covered;
        o.inner.style.transform = covered ? `translate3d(0,${(covered * H * 0.2).toFixed(1)}px,0)` : "";
        o.inner.style.opacity = String(1 - smooth(part(covered, 0.2, 0.62)));
      }
      for (const e of entries) {
        const at = (e.top - e.sheet.top) / H, d = (y0 + e.sheet.top) / H;
        // The story is all there at once: the camera (memory.ts) is what brings it in. Its heading arrives like the others.
        e.arrival.to(e.sheet.id === "journey" && !e.el.matches("h2") ? 1 : clamp((-d + landing(at) + 0.27) / 0.27));
      }
      memory.draw(y0);
    },
  };
}
export type SheetsScene = ReturnType<typeof createSheets>;
