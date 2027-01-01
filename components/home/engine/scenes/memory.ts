/**
 * "How I got here": one dark place, seen from a camera that moves through it. What comes next enters large and out of focus,
 * each time from somewhere else (`WORLD`). What was read soon settles in the distance and stays about there: from then on
 * only how far, how soft and how dim it is still changes. The last moment then goes to join them, and the list of what was
 * learned comes into the room it leaves.
 * Then nothing is rearranged and nothing is replaced: the whole view is handed to the glass as one picture, the same to the
 * pixel, and as we back away it bends and an edge comes in. It was seen in a lens all along (gl/glass.ts), and the lens
 * sits in a camera (gl/camera.ts). That turns its back to us and we go in through its
 * viewfinder, to the photos, which hang behind it at different depths and settle into their wall (photos.ts).
 * Everything follows the scroll position alone, so it runs backwards by itself.
 * Without motion, or in a very low window, none of this happens and the story is an ordinary list.
 */
import { clamp, hex, mix, mixRgb, part, seeded, smooth } from "../math";
import { FAR, SCREEN_AT, type Pose } from "../gl/screen";
import { topIn, type Stage } from "../stage";
import { createDefocus, picture } from "./defocus";
import { createLight } from "./light";

/** The part of the way that belongs to reading, and how much of the way is even: the camera is slow there, never still. */
const HOLD = 0.06, DRIFT = 0.55;
/** How much scroll it takes from the last moment to the list of what was learned, in screens. */
const LIST = 0.7;
/** How far red and blue stand apart at the edge of the window, on the screen, in pixels (defocus.ts). */
const LATERAL = 0.9;
/** Where a focused moment has its middle, down the window. The same as `top` in home.css. */
const EYE = 0.5;

/**
 * `step`: how much scroll it takes to get to this one from the one before, in screens.
 * `from`: where it comes from, out of focus: across and down from its place, in windows, and how large it is there.
 * `rest`: where the middle of its headline settles afterwards, from the middle of the window, and how large.
 * They keep to no rows: each has a height, a side and a size of its own.
 * `yaw`: how it hangs, in degrees, seen from elsewhere. More moments than places: the last three take turns.
 */
const WORLD: { step: number; from: [number, number, number]; rest: [number, number, number]; yaw: number }[] = [
  { step: 0, from: [0, 0, 1], rest: [-0.29, -0.23, 0.74], yaw: 13 },
  // While the first job went on: close by. Hardly more than a change of focus.
  { step: 0.46, from: [0.05, 0.42, 1.1], rest: [0.26, -0.32, 0.68], yaw: -14 },
  // Away from there: mostly depth.
  { step: 0.56, from: [-0.13, 0.44, 1.5], rest: [0.22, 0.35, 0.82], yaw: -10 },
  // Across from high school: down from the other side, while that one sinks away.
  { step: 0.64, from: [0.27, -0.22, 1.1], rest: [-0.06, 0.46, 0.68], yaw: 11 },
  // Back in Plano: a long way out, and straight at us, from above.
  { step: 0.52, from: [0.15, -0.36, 1.45], rest: [-0.16, -0.43, 0.78], yaw: 7 },
  { step: 0.52, from: [0.26, 0.4, 1.2], rest: [-0.27, 0.31, 0.82], yaw: 9 },
];
/** How bright a headline is 0, 1, 2, ... moments from the focus, and how far out of focus (see defocus.ts). */
const BEHIND = { seen: [1, 0.46, 0.33, 0.25, 0.2, 0.16], soft: [0, 3, 3.2, 3.4, 3.5, 3.6] };
const AHEAD = { seen: [1, 0.3, 0], soft: [0, 3.4, 4] };
/** Arriving, the focus now and then runs a hair past and comes back, never twice running. `often`: how many of the other
 * arrivals. Then ms and pixels of blur. */
const SLIP = { often: 0.7, ms: [100, 180], px: [0.45, 0.75] };
const along = (v: number[], z: number) => {
  const i = Math.min(Math.floor(z), v.length - 2);
  return mix(v[i], v[i + 1], clamp(z - i));
};
/** From `a` to `b`, leaving and arriving at these speeds. */
const curve = (a: number, b: number, go: number, stop: number, t: number) => a + (b - a) * t * t * (3 - 2 * t) + t * (1 - t) * (go * (1 - t) - stop * t);

/** In the camera's own units (gl/camera.ts): the screen on its back. */
const SCREEN = [SCREEN_AT.x, SCREEN_AT.y, SCREEN_AT.z];
/** A point of the camera, turned as it is: rolled first, then around, then tipped, as three.js does it. */
const turned = ([x, y, z]: number[], angle: number, tilt: number, roll: number) => {
  const u = x * Math.cos(roll) - y * Math.sin(roll), v = x * Math.sin(roll) + y * Math.cos(roll);
  const a = u * Math.cos(angle) + z * Math.sin(angle), b = -u * Math.sin(angle) + z * Math.cos(angle);
  return [a, v * Math.cos(tilt) - b * Math.sin(tilt), v * Math.sin(tilt) + b * Math.cos(tilt)];
};

/** Around the list, for its light to go into. */
const ROOM = 44;

/** After the list, in screens. */
const END = {
  /** All of it goes back a little, where it is. */
  back: [0, 0.6],
  /** The page hands the view to the glass, which draws the same picture: nothing is seen to happen. */
  take: [0.12, 0.2],
  /** The view bends and closes in, from past the corners of the window to the size of the lens. */
  bend: [0.2, 0.52], close: [0.2, 0.8],
  /** The camera turns its back to us, and we go in at its screen. */
  turn: [0.2, 1.1], dive: [1.06, 1.46],
  /** The photos begin to come, behind it. */
  photos: 0.54,
} as const;

/** A flat picture standing somewhere on the screen, for the glass. */
export interface Quad { views: HTMLCanvasElement[]; m: DOMMatrix; box: [number, number, number, number]; soft: number; seen: number }
/** What the glass and the camera around it are drawn from. Pixels, from the corner of the window. */
export interface Shot {
  /** The front glass as it is seen: its middle and radius. */
  x: number; y: number; R: number;
  /** The same when the view was still whole. */
  x0: number; y0: number; R0: number;
  /** All 0 to 1: how far it bends and how much of a lens it is. */
  bend: number; glass: number;
  /** How fast it is drawn away from us, and how far a glint has gone across. */
  rush: number; sweep: number;
  /** The camera around it. */
  body: Pose;
  /** The screen on the camera's back: its middle, and how large the page is in it, 1 being all the window. */
  eye: { quad: number[]; come: number };
  /** How the lens is turned, to lay the glass on it: from the screen back onto its face. Null when its back is to us. */
  lens: [number, number, number, number] | null;
  color: [number, number, number];
  /** Everything that was in view, back to front: the light, the headlines, the list. */
  words: Quad[];
  /** Set once drawn, by day: whether it is dark behind the menu at this point of the window. */
  behind?: (x: number, y: number) => boolean;
}


/** A smooth way through `keys`, each a time and then its values: one unbroken move, at rest only at its two ends. */
function path(keys: number[][], t: number): number[] {
  const last = keys.length - 1;
  let i = 0;
  while (i < last - 1 && t > keys[i + 1][0]) i++;
  const from = keys[i], to = keys[i + 1], span = to[0] - from[0], p = clamp((t - from[0]) / span);
  // What stood still does not lean into its next move: before that it would go the wrong way.
  const slope = (j: number, n: number) => (j <= 0 || j >= last || keys[j][n] === keys[j - 1][n] ? 0 : (keys[j + 1][n] - keys[j - 1][n]) / (keys[j + 1][0] - keys[j - 1][0]));
  return from.slice(1).map((v, k) => {
    const n = k + 1;
    return v * (2 * p ** 3 - 3 * p ** 2 + 1) + to[n] * (3 * p ** 2 - 2 * p ** 3) + span * (slope(i, n) * (p ** 3 - 2 * p ** 2 + p) + slope(i + 1, n) * (p ** 3 - p ** 2));
  });
}
export function createMemory(s: Stage, root: HTMLElement) {
  const section = root.querySelector<HTMLElement>('[data-sheet="journey"]');
  const track = section?.querySelector<HTMLElement>(".moments") ?? null;
  const rig = s.root.querySelector<HTMLElement>("[data-el=\"photos\"]:not([hidden]) .rig"), glass = rig?.querySelector<HTMLElement>(".glass") ?? null;
  const headings = [...(section?.querySelectorAll<HTMLElement>("h2") ?? [])];
  const items = [...(section?.querySelectorAll<HTMLElement>(".step") ?? [])].map((el, i) => ({
    el,
    /** Which color of the sky belongs to it. */
    tint: Number(el.closest<HTMLElement>("[data-era]")?.dataset.era ?? 0),
    place: WORLD[i < WORLD.length ? i : WORLD.length - 3 + ((i - WORLD.length) % 3)],
    top: 0, left: 0, w: 0, h: 0,
    /** The middle of its headline, from its own middle. */
    hx: 0, hy: 0,
    // Not known yet: the engine before this one may have left a moment far away.
    key: "?",
    lens: null as ReturnType<typeof createDefocus> | null,
    /** Whether it has been well out of focus since it was last read, and how often it has arrived. */
    away: false, came: 0,
  }));
  const end = items.length - 1, list = section?.querySelector<HTMLElement>(".aside") ?? null;
  let on = false, top = 0, under = "", drawn = "", here: HTMLElement | undefined, shot: Shot | null = null, dark: ((x: number, y: number) => boolean) | null = null;
  let light: ReturnType<typeof createLight> | null = null, listed: HTMLCanvasElement[] | null = null;
  /** At what scroll each is read, in screens: the moments, then the list. */
  let stops: number[] = [];

  // Also what the engine before this one may have left.
  const unfocus = () => {
    for (const o of items) {
      o.lens = null;
      o.key = "?";
      for (const e of o.el.querySelectorAll(".defocus")) e.remove();
      for (const e of o.el.querySelectorAll<HTMLElement>("h3, p, ul")) e.style.opacity = "";
    }
    light = null;
    listed = null;
    for (const e of s.root.querySelectorAll(".sky")) e.remove();
  };
  const lit = (now: HTMLElement | undefined) => {
    if (now === here) return;
    here?.removeAttribute("data-here");
    (here = now)?.setAttribute("data-here", "");
  };

  /** Once per arrival, and only on the way in: what is being read is left alone. Each pass differs, in the same order every visit. */
  let slipped = false;
  const slip = (o: (typeof items)[number], i: number, blur: number) => {
    if (blur > 0.7) o.away = true;
    if (!o.away || blur >= 0.3) return;
    o.away = false;
    const k = i * 31 + ++o.came * 7;
    slipped = !slipped && seeded(k) < SLIP.often;
    if (!slipped) return;
    const soft = mix(SLIP.px[0], SLIP.px[1], seeded(k + 1)) * (s.wide ? 1 : 0.7);
    o.el.querySelector("h3")!.animate(
      [{ filter: "blur(0px)" }, { filter: `blur(${soft.toFixed(2)}px)`, offset: mix(0.3, 0.55, seeded(k + 2)) }, { filter: "blur(0px)" }],
      { duration: mix(SLIP.ms[0], SLIP.ms[1], seeded(k + 3)), easing: "ease-in-out" },
    );
  };

  return {
    /** Before the sheets are measured: it decides how tall this one is. */
    layout() {
      if (!section || !track) return;
      const { H, V } = s;
      on = !s.still && H >= 460 && items.length > 1 && !!rig;
      unfocus();
      drawn = "";
      // Both, or the menu asks about a camera that is gone.
      shot = null;
      dark = null;
      if (rig) rig.style.visibility = "hidden";
      section.style.opacity = "";
      section.toggleAttribute("data-camera", on);
      for (const o of items) o.el.style.transform = o.el.style.opacity = o.el.style.zIndex = o.el.style.pointerEvents = "";
      if (list) list.style.transform = list.style.opacity = list.style.pointerEvents = list.style.filter = "";
      section.style.background = under = "";
      for (const el of headings) el.style.opacity = "";
      track.style.height = "";
      if (on) {
        stops = [];
        items.forEach((o, i) => {
          const r = document.createRange(), h3 = o.el.querySelector("h3")!, all = o.el.getBoundingClientRect();
          r.selectNodeContents(h3);
          const b = r.getBoundingClientRect();
          Object.assign(o, { left: o.el.offsetLeft, w: o.el.offsetWidth, h: o.el.offsetHeight, hx: b.x + b.width / 2 - all.x - all.width / 2, hy: b.y + b.height / 2 - all.y - all.height / 2 });
          stops.push(i ? stops[i - 1] + o.place.step : 0);
        });
        if (list) stops.push(stops[end] + LIST);
        track.style.height = `${V + (stops.at(-1)! + END.photos + 1) * H}px`;
      }
      top = topIn(track, root);
      if (!on) for (const o of items) o.top = topIn(o.el, root);
    },
    /** How long the move after the last moment is, in screens. 0: there is none. */
    get shotLength() {
      return on ? END.photos : 0;
    },
    /** Where the story begins to move by itself, in screens from the top of the index. */
    get from() {
      // Far off, but a number: with Infinity the sum in index.ts is not one, and the page froze for good.
      return on ? top / s.H : 1e9;
    },
    get shot() {
      return shot;
    },
    /** Whether the camera is what is behind this point. */
    dark: (x: number, y: number) => !!dark?.(x, y),
    /** Where the 3D canvas goes meanwhile. */
    view: glass,
    /** The scroll position that brings a link's moment into focus, for the keyboard. */
    stopAt(el: Element): number | null {
      if (!on) return null;
      const i = items.findIndex((o) => o.el.contains(el)), at = s.tl.index.full + top / s.H;
      return i >= 0 ? at + stops[i] : list?.contains(el) ? at + stops.at(-1)! : null;
    },
    /** `y0`: where the index begins on the screen. */
    draw(y0: number) {
      if (!section || !track) return;
      const { W, H, V, look } = s;
      if (!on || !rig || !glass) {
        // The date of the step being read is lit: the last one to have reached the middle of the screen.
        lit(items.filter((o) => y0 + o.top < H * 0.55).at(-1)?.el);
        return;
      }
      // `q`: scroll since the first moment, in screens. `a`: scroll since the list. `c`: how far the camera has come, in
      // moments, the list counting as one.
      const from = y0 + top, q = -from / H, done = stops.at(-1)!, a = q - done, at = clamp(q, 0, done);
      const n = clamp(stops.findLastIndex((v) => v <= at), 0, stops.length - 2), even = part(at, stops[n], stops[n + 1]), t = part(even, HOLD / 2, 1 - HOLD / 2);
      const c = n + mix(smooth(t), even, DRIFT), focus = n + smooth(part(t, 0.24, 0.76));
      const back = part(a, ...END.back) ** 1.4, melt = smooth(part(a, 0.05, 0.36)), soon = clamp(from / H);
      // The heading comes first. Only then is there anything to remember.
      const come = 1 - smooth(part(from / H, 0.02, 0.44));
      // While the chapter arrives, the first moment sits close under the heading and only then settles into its place.
      const high = Math.max(0, H * EYE - items[0].h / 2 - H * 0.07) * smooth(part(soon, 0, 0.7));

      // The dark it all hangs in. It ends as the page of the photos.
      const sky = [...look.sky].map((v) => hex(v).map((x) => x * (look.day ? 1 : 0.42)) as [number, number, number]);
      const rgb = (v: string) => v.match(/\d+/g)!.map(Number) as [number, number, number];
      const shade = mixRgb(rgb(mixRgb(sky[items[n].tint], sky[(items[n + 1] ?? items[n]).tint], smooth(even))), hex(look.paper), mix((look.day ? 0.5 : 0.75) * melt, 1, smooth(part(a, ...END.turn))));
      if (shade !== under) section.style.background = under = shade;
      lit(items[clamp(Math.round(c), 0, end)].el);
      for (const el of headings) el.style.opacity = part(y0 + topIn(el, root), s.nav * 0.35, s.nav * 1.1).toFixed(3);

      // Drawn shortly before they are needed, one picture a frame, and again in the other colors. The camera comes last.
      if (drawn !== look.ink) {
        unfocus();
        drawn = look.ink;
      }
      if (from < H * 2.2 && a < 3) {
        const next = items.find((o) => !o.lens?.ready);
        if (!light) light = createLight(section, items.map((o) => o.tint), look.day);
        else if (!light.ready) light.draw();
        else if (next) {
          if (!next.lens) {
            // Read while it is flat and square to us.
            next.el.style.transform = "translateY(-50%)";
            // Red and blue part along the line from the middle of the window to where it hangs, the more the further out.
            const { from: [fx, fy], rest: [rx, ry, rs] } = next.place, lean = (x: number, y: number, size: number): [number, number] => {
              const k = (LATERAL / size) * Math.min(1, 1 / (Math.hypot(2 * x, 2 * y) || 1));
              return [2 * x * k, 2 * y * k];
            };
            next.lens = createDefocus(next.el, look.day, next.tint, { ahead: lean(fx, fy, 1), behind: lean(rx, ry, rs) }, [rx * 2, ry * 2]);
          }
          next.lens.draw();
          next.key = "?";
        }
        if (next) s.kick();
      }

      const P = Math.max(W, H * 1.25), middle = Math.max(from, 0) + H * EYE - high, pane = Math.max(0, y0 + section.offsetTop);
      // Sideways there is less room on a phone, and the text is as wide as the window.
      const room = W * clamp((W - 340) / 700, 0.37, 1);
      // The page goes, and under it the glass has the same picture. Without 3D there is none: the words only fade.
      const taken = s.lens ? smooth(part(a, ...END.take)) : part(a, 0.2, 1.05);
      section.style.opacity = taken ? (1 - taken).toFixed(3) : "";
      const lens = s.lens && taken > 0 && a < END.dive[1];
      const words: Quad[] = [];
      for (const [i, o] of items.entries()) {
        const { from: [fx, fy, fs], rest: [rx, ry, rs], yaw } = o.place, d = c - i, blur = Math.abs(i - focus), side = i > focus ? AHEAD : BEHIND;
        // In from `from`, through its place, on to `rest`. There it stays, but for a little parallax, less and less of it.
        const sx = fx * (room + W) * 0.5, sy = fy * H, ex = rx * room - o.hx * rs, ey = ry * H - o.hy * rs, last = i === end;
        const e = clamp(d + 1), go = clamp(d), far = d > 1 ? 1 - 0.04 * (1 - 1 / d) : 1;
        // `least`: it passes its place at this speed or faster, or one that turns back there would stand still.
        const track = (s0: number, s1: number, mid: number, least = Infinity) => {
          // The last one comes in as fast as it did when it stayed: heading for where it ends up, it rushed.
          const speed = Math.min((last ? -s0 : s1 - s0) * 0.42, least);
          return d < 0 ? curve(s0, mid, (mid - s0) * 0.8, speed, e) : curve(mid, s1, speed, 0, go);
        };
        // Up through its place, or down through it if it comes from above and settles below.
        const way = sy < 0 && ey > 0 ? -1 : 1;
        let x = track(sx, ex, 0) * far, y = way * track(way * sy, way * ey, 0, -H * 0.45) * far, size = (d < 0 ? mix(fs, 1, smooth(e)) : mix(1, rs, smooth(go))) * far;
        // At the end all of it goes back together, each where it is.
        const away = 1 / (1 + 0.22 * back);
        // The first one comes forward out of the dark, into focus.
        if (!i) {
          y += (1 - come) * H * 0.07;
          size *= 1 + (1 - come) * 0.12;
        }
        x *= away;
        y *= away;
        size *= away;
        const deep = 1 / size, py = middle + y, turn = yaw * (d < 0 ? -smooth(clamp(-d * 1.4)) : smooth(go));
        // Dimmer where the menu is.
        const dim = blur < 0.5 && a < 0.05 ? 1 : mix(0.5, 1, part(py, s.nav * 0.6, s.nav * 2.4));
        // As light, the ones further back can be made out again.
        const sharp = blur < 1 ? clamp(blur - 0.3) / 0.7 : blur, own = along(side.seen, sharp) * (look.day ? 1 - 0.3 * clamp(blur) : 1), seen = mix(own, i === end ? 0.7 : Math.max(own, 0.4), melt) * dim;
        const soft = Math.max(along(side.soft, sharp < 1 ? sharp ** 1.5 : sharp), 2.6 * (1 - come));
        if (a < 0) slip(o, i, blur);
        light?.move(i, W / 2 + x * 0.6, py - pane, Math.abs(d));
        const gone = seen < 0.01 || d < -1.9;
        const hang = `perspective(${P.toFixed(0)}px) translate3d(${(x * deep).toFixed(1)}px,${(y * deep).toFixed(1)}px,${(P * (1 - deep)).toFixed(1)}px) rotateY(${turn.toFixed(3)}deg)`, css = `translateY(${(-o.h / 2 - high).toFixed(1)}px) ${hang}`;
        if (lens && !gone && o.lens?.ready) {
          const { head, pad, w, h, views } = o.lens;
          // From the middle of the element, which it turns around.
          const m = new DOMMatrix().translate(o.left + o.w / 2, H / 2 + o.h / 2).multiply(new DOMMatrix(css));
          words.push({ views, m, box: [head.offsetLeft - pad - o.w / 2, head.offsetTop - pad - o.h / 2, w, h], soft, seen });
        }
        // The small print goes first and comes last.
        const show = gone ? 0 : seen * come, print = (1 - smooth(part(Math.max(blur, part(a, 0, 0.22)), 0.1, 0.62))) * part(come, 0.4, 1), key = `${css}${soft.toFixed(3)}${show.toFixed(3)}${print.toFixed(3)}`;
        if (key === o.key) continue;
        o.key = key;
        const near = Math.abs(d) < 0.5 && a < 0.2 && come > 0.5 ? "" : "none";
        // See-through, not hidden: a screen reader still finds the words.
        o.el.style.opacity = show.toFixed(3);
        o.el.style.pointerEvents = near;
        if (!show) continue;
        o.el.style.transform = css;
        o.el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
        // The first one is still on its way while it comes out of the dark.
        o.lens?.to(soft, print, d < 0 || (!i && come < 1));
      }
      if (list) {
        // Not one of the moments: smaller, from just in front and below, once there is room.
        // It is there a while before its place and after: it is the most to read, and nothing may hold still.
        const enter = smooth(part(c - end, 0.35, 0.85)), size = (1 + (1 - enter) * 0.1) / (1 + 0.22 * back);
        // It goes on rising a little the whole time it is there, or a scroll at its place would show nothing.
        // Without 3D there is no lens to take it over: it leaves upwards as it fades.
        const rise = (0.45 - part(q, done - 0.3, done + 0.4)) * H * 0.1 - (s.deep ? 0 : part(a, 0.2, 1.05) * H * 0.4);
        list.style.transform = `translateY(${(-list.offsetHeight / 2 + rise + (1 - enter) * H * 0.07).toFixed(1)}px) scale(${size.toFixed(4)})`;
        list.style.opacity = enter.toFixed(3);
        list.style.filter = enter < 1 ? `blur(${((1 - enter) * 6).toFixed(1)}px)` : "";
        list.style.pointerEvents = enter > 0.9 && a < 0.2 ? "" : "none";
      }
      light?.show(smooth(1 - soon));

      /* ---------- the lens, and the camera around it ---------- */
      shot = null;
      dark = null;
      if (lens) {
        // It starts past the corners of the window, which makes it the view itself; the edge comes in from one side first.
        const close = part(a, ...END.close), dive = part(a, ...END.dive), into = smooth(part(dive, 0, 0.5));
        const R0 = Math.hypot(W, V) * 0.62, R1 = Math.min(W * (s.wide ? 0.098 : 0.15), H * 0.19);
        // First straight back, until the lens and what is around it fill the window: that it was a camera all along. Then one
        // sweep, close, along the lens and over the dials on its top to the screen. It is never all in sight until the screen
        // is. When, how far round and how far over, the point of the camera in the middle of the window, and how near (times
        // `R1`). It only ever goes the one way round.
        const [around, tipped, px, py, pz, nearness] = path([
          [0.2, 0, 0, 0, 0, 0, Math.log(R0 / R1)],
          [0.64, 0, 0, 0, 0, 0, Math.log(2.5)],
          [0.88, 1.4, 0.72, -1.3, 1.2, -3, Math.log(2.9)],
          [1.02, 2.4, 0.4, 0.9, 0.8, -4.4, Math.log(2.7)],
          [1.22, Math.PI, 0, SCREEN[0], SCREEN[1], SCREEN[2], Math.log(1.9)],
        ], a);
        const rolled = 0, grown = Math.log(R1) + nearness;
        // In the end its screen is larger than the window.
        const size = Math.exp(mix(grown, Math.log(1.06 * Math.max(W / SCREEN_AT.w, V / SCREEN_AT.h)), dive < 0.3 ? (dive * dive) / 0.51 : (dive - 0.15) / 0.85));
        const spun = (v: number[]) => turned(v, around, tipped, rolled);
        // Going in, the middle of the window settles on the middle of its screen.
        const held = [px, py, pz].map((v, i) => mix(v, SCREEN[i], into)), [hx, hy, hz] = spun(held).map((v) => v * size);
        const tx = W / 2, ty = V / 2;
        const body = { x: tx - W / 2 - hx, y: V / 2 - ty - hy, z: -hz, R: size, angle: around, tilt: tipped, roll: rolled, air: look.day ? 0 : smooth(part(close, 0.2, 0.8)) * (1 - into) };
        // Where the front glass comes out, nearer or further for how far it has gone.
        const near = (FAR * size) / (FAR * size - body.z), x = W / 2 + body.x * near, y = V / 2 - body.y * near, R = size * near;
        const glassy = smooth(part(close, 0.06, 0.62));
        // The glass is a circle on the lens's face: how that face lies on the screen, turned back to front.
        const [ux, uy] = spun([1, 0, 0]), [vx, vy] = spun([0, -1, 0]), det = ux * -vy + vx * uy;
        const lensed: Shot["lens"] = spun([0, 0, 1])[2] > 0.02 ? [-vy / det, -vx / det, uy / det, ux / det] : null;
        // Where the four corners of the screen on its back come out: the page is laid on exactly those.
        const corner = (cx: number, cy: number) => {
          const [px, py, pz] = spun([SCREEN_AT.x + (cx * SCREEN_AT.w) / 2, SCREEN_AT.y + (cy * SCREEN_AT.h) / 2, SCREEN[2]]).map((v) => v * size);
          const f = (FAR * size) / (FAR * size - body.z - pz);
          return [W / 2 + (body.x + px) * f, V / 2 - (body.y + py) * f];
        };
        // From behind, its right is our left. Top left, top right, bottom right, bottom left.
        const quad = [corner(1, 1), corner(-1, 1), corner(-1, -1), corner(1, -1)];
        const area = quad.reduce((sum, [px, py], i) => sum + px * quad[(i + 1) % 4][1] - quad[(i + 1) % 4][0] * py, 0) / 2;
        // Turned from us there is no screen: a speck behind the camera.
        const eye = { quad: area > 400 ? quad.flat() : [x - 1, y - 1, x + 1, y - 1, x + 1, y + 1, x - 1, y + 1], come: smooth(part(dive, 0.15, 1)) };
        // Back to front: the light, what was read, and the list nearest.
        for (const p of light?.pictures() ?? []) {
          const { width: w, height: h } = p.box;
          words.unshift({ views: [p.el, p.el], m: new DOMMatrix().translate(p.box.x + w / 2, p.box.y + h / 2), box: [-w / 2, -h / 2, w, h], soft: 1, seen: p.seen * (1 - glassy) });
        }
        if (list && listed) {
          const w = list.offsetWidth, h = list.offsetHeight;
          // It goes out of focus as we draw away, once it is in the glass.
          const soft = 1 + 2 * smooth(part(a, END.bend[0], 0.55));
          const m = new DOMMatrix().translate(list.offsetLeft + w / 2, Math.round(H / 2) + h / 2).multiply(new DOMMatrix(list.style.transform));
          words.push({ views: listed, m, box: [-w / 2 - ROOM, -h / 2 - ROOM, w + ROOM * 2, h + ROOM * 2], soft, seen: Number(list.style.opacity || 1) });
        }
        // As we back away it melts further out of focus and into the dark of the glass, gone before the camera turns.
        const fade = smooth(part(a, 0.38, 0.74));
        for (const o of words) {
          o.seen *= 1 - fade;
          o.soft = mix(o.soft, o.views.length, fade);
        }
        shot = {
          x, y, R, x0: W * 0.5, y0: V * 0.5, R0, body, eye, lens: lensed, bend: smooth(part(a, ...END.bend)), glass: glassy,
          rush: Math.sin(Math.PI * part(a, END.close[0], 0.66)) ** 2, sweep: part(a, 0.3, 0.8), color: rgb(shade), words,
        };
        // How large the camera is and how far in we are, for scripts/home/story.mjs.
        rig.dataset.wide = ((8 * R) / W).toFixed(2);
        rig.dataset.dive = dive.toFixed(2);
        // By day the menu is white where what was drawn behind it is dark (gl/glass.ts reads that off the picture).
        const made = shot;
        if (dive < 1) dark = (px, py) => !!made.behind?.(px, py);
      }
      // The list is painted once, shortly before it is needed, standing flat as it was when it was read.
      if (list && !listed && s.lens && a > -0.6 && a < END.dive[1]) {
        const was = list.style.transform;
        list.style.transform = "translateY(-50%)";
        // Sharp, then two depths of out of focus, all with the same room around them. The discs are soft: half the size will do.
        listed = [picture(list, Math.min(s.dpr, 2), ROOM), picture(list, 0.75, ROOM, 8), picture(list, 0.5, ROOM, 20)];
        list.style.transform = was;
        s.kick();
      }
      rig.style.visibility = shot ? "visible" : "hidden";
    },
  };
}
