import { clamp, hex, mix, part, type RGB } from "./math";
import { F, HEAD, poured, Z } from "./timeline";
import type { Stage } from "./stage";
import type { Liquid } from "./scenes/liquid";
import type { Pile } from "./scenes/pile";
import type { SheetsScene } from "./scenes/sheets";
import type { WallScene } from "./scenes/wall";

const DARK = "#16161a", WHITE = "#ffffff";

/** What a word over a busy picture carries around it. */
const halo = (dark: boolean) => (dark ? "#ffffffe6" : "#1c0d06d9");

/**
 * The menu bar takes its colors from whatever is behind it: solid where words scroll under it, clear where the picture
 * should run to the top. Over the zoom and the ice no single color reads across the whole bar, so each word looks at what
 * is behind it.
 */
export function createBar(s: Stage, bar: HTMLElement, wall: WallScene, liquid: Liquid, pile: Pile, sheets: SheetsScene) {
  let words: { el: HTMLElement; x: number; y: number; color: string }[] = [], shown = "";

  /** [color behind, how solid, text color] */
  const behind = (): [string, number, string] => {
    const { u, r, f, look } = s, ice = pile.any();
    const light = (dark: boolean) => (dark ? DARK : WHITE);
    if (r < HEAD) return [look.paper, 1, look.nav];
    if (f < F.zoom[1]) return [look.paper, 1 - part(f, F.zoom[0] + 0.3, F.zoom[0] + 0.7), f < F.zoom[0] + 0.62 ? look.nav : WHITE];
    if (u < Z.lean[1]) {
      const clear = u > Z.lean[0] || ice;
      return [look.red, clear ? 0 : part(part(f, ...F.up), 0.02, 0.1), light(look.day && u > Z.lean[0] && (pile.full() || (liquid.homeward && liquid.cap > 0.05 && liquid.top < 0.03)))];
    }
    if (u < Z.coffee[1]) return [look.room, 0, light(look.day && (poured(u) >= 1 || pile.full() || liquid.top < 0.03))];
    if (u < Z.fall[1]) return [look.road, part(u, ...Z.grid) * (1 - part(u, Z.fall[0], Z.fall[0] + 0.15)) * 0.94, look.day || u > mix(...Z.fall, 0.55) ? look.nav : WHITE];
    if (r > s.tl.index.full - (s.nav * 0.6) / s.H && r < s.tl.index.end + 1 - sheets.lip - (s.nav + 16) / s.H) return [sheets.behindBar(r), 1, look.nav];
    if (u < 18.27) return [look.skills, u < 15.2 ? 1 : 0, look.nav];
    return [look.paper, 1 - part(u, mix(...Z.rise, 0.6), mix(...Z.rise, 0.95)), look.nav];
  };

  return {
    layout() {
      const top = bar.getBoundingClientRect();
      words = [...bar.querySelectorAll<HTMLElement>("[data-bar-word]")].filter((el) => el.offsetWidth).map((el) => {
        const b = el.getBoundingClientRect();
        el.style.color = "";
        return { el, x: b.left - top.left + b.width / 2, y: b.top - top.top + b.height / 2, color: "" };
      });
      shown = "";
    },
    /** The next draw writes the colors again. */
    forget() {
      shown = "";
    },
    draw() {
      const { u, f, look } = s, [color, solid, text] = behind(), key = `${color}|${solid.toFixed(2)}|${text}`;
      if (key !== shown) {
        shown = key;
        bar.style.setProperty("--bar", (hex(color) as RGB).join(" "));
        bar.style.setProperty("--bar-solid", clamp(solid).toFixed(2));
        bar.style.setProperty("--bar-text", hex(text).join(" "));
        bar.style.setProperty("--halo", halo(text === DARK));
      }
      const zoom = look.day && f > F.zoom[0] + 0.5 && f < F.zoom[1], ice = !zoom && u > 3.4 && u < Z.coffee[1] && pile.any();
      bar.toggleAttribute("data-ice", ice);
      for (const w of words) {
        const dark = zoom ? !wall.onRed(w.x, w.y) : ice && look.day ? liquid.top < 0.1 || pile.covers(w.x, w.y) : null, next = dark === null ? "" : dark ? DARK : WHITE;
        if (next === w.color) continue;
        w.el.style.color = w.color = next;
        if (dark === null) w.el.style.removeProperty("--halo");
        else w.el.style.setProperty("--halo", halo(dark));
      }
    },
  };
}
export type Bar = ReturnType<typeof createBar>;
