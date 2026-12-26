import { clamp, part, smooth } from "../math";
import { createArrival, type Arrival } from "../reveal";
import { topIn, type Stage } from "../stage";
import type { SheetId } from "../timeline";

const IDS: SheetId[] = ["projects", "experience", "education", "certifications"];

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
 * Projects, jobs, schools and certificates: the still part of the page. It is ordinary markup in the document, laid over
 * the stage, so the browser scrolls it like any other page. Here it is only measured, so the timeline leaves it exactly the
 * room it needs, and its edges and lines are eased in.
 */
export function createSheets(s: Stage) {
  const root = s.el("index"), lip = s.el("index-lip");
  // Not known yet: the engine before this one may have left a sheet faded back.
  const sheets: Sheet[] = IDS.flatMap((id) => {
    const el = root.querySelector<HTMLElement>(`[data-sheet="${id}"]`);
    return el ? [{ id, el, inner: el.firstElementChild as HTMLElement, top: 0, curve: NaN, covered: NaN }] : [];
  });
  const entries: Entry[] = sheets.flatMap((sheet) =>
    [...sheet.el.querySelectorAll<HTMLElement>("h2,[data-entry]")].map((el) => {
      const big = el.matches("h2") ? [el] : [...el.querySelectorAll<HTMLElement>("h3")];
      return { el, sheet, top: 0, arrival: createArrival(s, big, [...el.querySelectorAll<HTMLElement>("p")]) };
    }),
  );
  let end = 0;

  return {
    sheets,
    entries,
    /** Everything the timeline needs to know, in screens. */
    layout() {
      for (const e of entries) e.top = topIn(e.el, root);
      for (const o of sheets) o.top = o.el.offsetTop;
      end = lip.offsetHeight / s.H;
      const at = Object.fromEntries(IDS.map((id) => [id, (sheets.find((o) => o.id === id)?.top ?? 0) / s.H])) as Record<SheetId, number>;
      return { length: root.offsetHeight / s.H, at };
    },
    place(top: number) {
      root.style.top = `${top}px`;
    },
    /** The curve at the bottom, in screens. */
    get lip() {
      return end;
    },
    /** The color of the sheet that is `y` pixels down the screen. */
    behind(y: number): string {
      let id = sheets[0]?.id ?? "projects";
      for (const o of sheets) if ((s.tl.index.full - s.r) * s.H + o.top < y) id = o.id;
      return s.look.sheets[id];
    },
    draw() {
      const { r, H, W, still } = s, y0 = (s.tl.index.full - r) * H;
      if (y0 > s.V || r > s.tl.index.end + 1.2) return;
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
        const l = landing((e.top - e.sheet.top) / H), d = (y0 + e.sheet.top) / H;
        e.arrival.to(clamp((-d + l + 0.27) / 0.27));
      }
    },
  };
}
export type SheetsScene = ReturnType<typeof createSheets>;
