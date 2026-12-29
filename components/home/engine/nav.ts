import { hex, mixRgb, part } from "./math";
import { F, HEAD, poured, Z } from "./timeline";
import type { Stage } from "./stage";
import type { Liquid } from "./scenes/liquid";
import type { Pile } from "./scenes/pile";
import type { SheetsScene } from "./scenes/sheets";
import type { WallScene } from "./scenes/wall";

const DARK = "#1c1c1a", LIGHT = "#f5f5f4";
/** How much of the page's color lies over pictures of any color: they are still there, and the words can be read. */
const VEIL = 0.78;
/** By night the ice and the coffee are lit, and get a soft shade at the top of the screen. */
const SHADE = 0.6;

/**
 * The site's menu has no background, so on this page it has to suit whatever is behind it. This is the one thing the home
 * page changes outside itself (globals.css, "Nav tint"), and `destroy` takes it back.
 *
 * What is drawn runs on behind the menu to the top of the screen. Only running text fades out under it, into the color of
 * its page. By day the words are dark, and white over red: a word that lies across the edge of the red changes color
 * exactly there. No glow around them: that was tried, and looked like a rendering fault.
 */
export function createNav(s: Stage, wall: WallScene, liquid: Liquid, pile: Pile, sheets: SheetsScene) {
  const nav = document.querySelector<HTMLElement>("[data-site-header]");
  const items = [...(nav?.querySelectorAll<HTMLElement>("a, button") ?? [])].map((el) => ({ el, x: 0, y: 0, w: 0, shown: "", snap: 0 }));
  let shown = "";

  /** [color of the page there, how much of it, whether it reaches further down and fades more slowly] */
  const behind = (): [string, number, boolean] => {
    const { u, r, f, look, tl, nav: high, H } = s, { index } = tl;
    if (f < F.zoom[1]) return [look.paper, 0, false];
    if (u < Z.lean[0] && !pile.any()) {
      // The car spins and leaves in pale smoke. After it the page is plain red, and what scrolls up is text.
      const gone = f >= F.up[1];
      return [gone ? look.red : mixRgb(hex(look.glow), hex(look.red), part(f, ...F.up)), gone ? 1 : 0.6 * part(f, F.enter[1], F.enter[1] + 0.3), !gone];
    }
    if (u < Z.coffee[1]) return [look.room, look.day ? 0 : SHADE * part(u, Z.lean[0], Z.lean[0] + 0.2) * (1 - part(u, Z.coffee[1] - 0.15, Z.coffee[1])), true];
    if (u < Z.fall[1]) return [look.road, VEIL * part(u, Z.grid[0], Z.grid[0] + 0.2) * (1 - part(u, Z.fall[0], Z.fall[0] + 0.15)), true];
    if (r > index.full - (high * 0.6) / H && r < index.end + 1 - sheets.lip - high / H) return [sheets.behind(high * 0.6), sheets.veil, false];
    if (r < index.end + 0.5) return [look.skills, 1, false];
    return [look.paper, VEIL * (1 - part(u, ...Z.contact)), true];
  };
  /** By day: whether white is what can be read here: over the red, and over the camera. */
  const red = (x: number, y: number) => {
    const { r, f, u } = s;
    if (sheets.dark(x, y)) return true;
    if (r < HEAD || u >= Z.coffee[1]) return false;
    if (f < F.zoom[1]) return wall.onRed(x, y);
    // Dark can be read on ice and on red, so ice that only touches the word is enough.
    if ([-8, 0, 8].some((d) => pile.covers(x, y + d))) return false;
    return u < Z.lean[1] ? !(liquid.homeward && liquid.top < y / s.H) : !(poured(u) >= 1 || liquid.top < y / s.H);
  };
  /** One color, or a gradient with hard edges. */
  const ink = (o: (typeof items)[number]) => {
    if (!s.look.day || !o.w) return "";
    const n = Math.ceil(o.w / 3), stops: string[] = [];
    let was = red(o.x, o.y), white = 0;
    const first = was;
    for (let i = 0; i <= n; i++) {
      let x = (o.w * i) / n, from = x - o.w / n;
      const now = red(o.x + x, o.y);
      if (now) white++;
      if (now === was) continue;
      // The edge itself, to a tenth of a pixel.
      for (let j = 0; j < 5; j++) {
        const half = (from + x) / 2;
        if (red(o.x + half, o.y) === now) x = half;
        else from = half;
      }
      stops.push(`${was ? LIGHT : DARK} ${x.toFixed(1)}px`, `${now ? LIGHT : DARK} ${x.toFixed(1)}px`);
      was = now;
    }
    if (!stops.length) return first ? LIGHT : "";
    // An icon cannot be split, and dark is the safer one.
    return o.el.querySelector("svg") ? (white > n ? LIGHT : "") : `linear-gradient(90deg, ${first ? LIGHT : DARK} 0, ${stops.join(", ")})`;
  };

  return {
    layout() {
      for (const o of items) {
        const b = o.el.getBoundingClientRect(), css = getComputedStyle(o.el), pad = o.el.querySelector("svg") ? 0 : parseFloat(css.paddingLeft);
        Object.assign(o, { x: b.x + pad, y: b.y + b.height / 2, w: Math.max(0, b.width - 2 * pad) });
      }
    },
    draw() {
      if (!nav) return;
      const [color, solid, far] = behind(), key = `${color}|${solid.toFixed(2)}|${far}`;
      if (key !== shown) {
        shown = key;
        nav.style.setProperty("--nav-tint", color);
        nav.style.setProperty("--nav-solid", solid.toFixed(2));
        nav.style.setProperty("--nav-reach", far ? "175%" : "100%");
      }
      for (const o of items) {
        const to = ink(o);
        if (to === o.shown) continue;
        o.shown = to;
        // At once: the fade that belongs to pointing at a link is slower than falling ice.
        o.el.toggleAttribute("data-snap", true);
        clearTimeout(o.snap);
        o.snap = window.setTimeout(() => o.el.removeAttribute("data-snap"), 60);
        const split = to.startsWith("linear");
        o.el.toggleAttribute("data-light", to === LIGHT);
        o.el.toggleAttribute("data-split", split);
        o.el.style.setProperty("--ink", split ? to : "");
      }
    },
    destroy() {
      for (const p of ["--nav-tint", "--nav-solid", "--nav-reach"]) nav?.style.removeProperty(p);
      for (const { el } of items) {
        el.removeAttribute("data-light");
        el.removeAttribute("data-snap");
        el.removeAttribute("data-split");
        el.style.removeProperty("--ink");
      }
    },
  };
}
