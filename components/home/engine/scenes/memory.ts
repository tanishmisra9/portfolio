/**
 * "How I got here": one dark place, seen from a camera that moves through it. What comes next enters large and out of focus,
 * each time from somewhere else (`WORLD`). What was read soon settles in the distance and stays about there: from then on
 * only how far, how soft and how dim it is still changes. The last moment then goes to join them, and the list of what was
 * learned comes into the room it leaves.
 * Then nothing is rearranged: what is in view goes back, its lights spread, the view bends, and an edge comes in. It was
 * seen in a lens all along (gl/glass.ts), and the lens sits in a camera (camera.ts). That stands among the photos
 * (photos.ts), which come up around and in front of it until it is behind the one that was reflected in it.
 * Everything follows the scroll position alone, so it runs backwards by itself.
 * Without motion, or in a very low window, none of this happens and the story is an ordinary list.
 */
import { clamp, glide, hex, mix, mixRgb, part, seeded, smooth } from "../math";
import { topIn, type Stage } from "../stage";
import { paintCamera } from "./camera";
import { createDefocus } from "./defocus";
import { createLight } from "./light";

/** The part of the way that belongs to reading, and how much of the way is even: the camera is slow there, never still. */
const HOLD = 0.12, DRIFT = 0.36;
/** How much scroll it takes from the last moment to the list of what was learned, in screens. */
const LIST = 0.8;
/** How far red and blue stand apart at the edge of the window, on the screen, in pixels (defocus.ts). */
const LATERAL = 0.9;
/** Where a focused moment has its middle, down the window. The same as `top` in home.css. */
const EYE = 0.5;

/**
 * `step`: how much scroll it takes to get to this one from the one before, in screens.
 * `from`: where it comes from, out of focus: across and down from its place, in windows, and how large it is there.
 * `rest`: where the middle of its headline settles afterwards, from the middle of the window, and how large.
 * `yaw`: how it hangs, in degrees, seen from elsewhere. More moments than places: the last three take turns.
 */
const WORLD: { step: number; from: [number, number, number]; rest: [number, number, number]; yaw: number }[] = [
  { step: 0, from: [0, 0, 1], rest: [-0.27, -0.31, 0.8], yaw: 12 },
  // While the first job went on: close by. Hardly more than a change of focus.
  { step: 0.5, from: [0.05, 0.42, 1.1], rest: [0.23, -0.26, 0.74], yaw: -12 },
  // Away from there: mostly depth.
  { step: 0.58, from: [-0.06, 0.46, 1.5], rest: [0.14, 0.34, 0.78], yaw: -10 },
  // Across from high school: down from the other side, while that one sinks away.
  { step: 0.6, from: [0.32, -0.27, 1.1], rest: [0.02, -0.36, 0.72], yaw: 8 },
  // Back in Plano: a long way out, and straight at us.
  { step: 0.54, from: [0.02, 0.48, 1.45], rest: [-0.25, -0.35, 0.76], yaw: 12 },
  { step: 0.54, from: [0.3, 0.42, 1.2], rest: [-0.22, 0.33, 0.78], yaw: -8 },
];
/** How bright a headline is 0, 1, 2, ... moments from the focus, and how far out of focus (see defocus.ts). */
const BEHIND = { seen: [1, 0.46, 0.33, 0.25, 0.2, 0.16], soft: [0, 2.2, 2.6, 2.9, 3.1, 3.2] };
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

/** After the list, in screens. */
const END = {
  /** All of it goes back a little, where it is. */
  back: [0, 0.8],
  /** The words turn to light, and the picture is taken over by the glass. */
  melt: [0.1, 0.46],
  /** The view bends and closes in, from past the corners of the window to the size of the lens. */
  bend: [0.24, 0.8], close: [0.42, 1.16],
  /** What it is about to photograph, in the glass. */
  red: [0.78, 1.3],
  /** We go around its left shoulder. */
  turn: [0.92, 1.62],
  /** The photos begin to come up. From there the camera goes back among them, until it is behind one. */
  photos: 1.12, among: [1.1, 1.94],
} as const;

/** What the glass is drawn from. Pixels, from the corner of the window. */
export interface Shot {
  x: number; y: number; R: number;
  /** The same when the view was still whole. */
  x0: number; y0: number; R0: number;
  /** All 0 to 1: how far it bends, how much of a lens it is, how clear the photo is in it. */
  bend: number; glass: number; red: number;
  /** How the camera is turned to us. */
  yaw: number;
  /** How wide the round glass looks from there. */
  slim: number;
  color: [number, number, number];
  /** What is left of each headline: its pictures, where they are, how soft and how bright. */
  words: { views: HTMLCanvasElement[]; m: DOMMatrix; box: [number, number, number, number]; soft: number; seen: number }[];
}

/** `hero`: where the photo that is reflected in the glass is on the screen. */
export function createMemory(s: Stage, root: HTMLElement, hero: () => { x: number; y: number; w: number; h: number } | null) {
  const section = root.querySelector<HTMLElement>('[data-sheet="journey"]');
  const track = section?.querySelector<HTMLElement>(".moments") ?? null;
  const rig = s.root.querySelector<HTMLElement>("[data-el=\"photos\"]:not([hidden]) .rig"), glass = rig?.querySelector<HTMLElement>(".glass") ?? null, cover = rig?.querySelector<HTMLElement>(".shade") ?? null;
  const heading = section?.querySelector<HTMLElement>("h2");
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
  let on = false, veil = 1, top = 0, color = "", under = "", drawn = "", here: HTMLElement | undefined, shot: Shot | null = null, u = 1, dark: ((x: number, y: number) => boolean) | null = null;
  let light: ReturnType<typeof createLight> | null = null, camera: ReturnType<typeof paintCamera> | null = null;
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
      const { W, H, V } = s;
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
      section.style.background = color = under = "";
      if (heading) heading.style.opacity = "";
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
        const size = Math.min(W * (s.wide ? 0.152 : 0.36), H * 0.255);
        if (Math.abs(size - u) > 1) {
          u = size;
          camera = null;
          for (const e of rig!.querySelectorAll("canvas.part")) e.remove();
        }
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
      return on ? top / s.H : Infinity;
    },
    get shot() {
      return shot;
    },
    /** Whether the camera is what is behind this point. */
    dark: (x: number, y: number) => !!dark?.(x, y),
    /** Where the 3D canvas goes meanwhile. */
    view: glass,
    /** The color of the sheet just now, or "" when it has its own bands. */
    get color() {
      return color;
    },
    /** How much of that color the menu needs behind it, 0 to 1: none while the view stands and only light passes there. */
    get veil() {
      return on ? veil : 1;
    },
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
      if (!on || !rig || !glass || !cover) {
        // The date of the step being read is lit: the last one to have reached the middle of the screen.
        lit(items.filter((o) => y0 + o.top < H * 0.55).at(-1)?.el);
        return;
      }
      // `q`: scroll since the first moment, in screens. `a`: scroll since the list. `c`: how far the camera has come, in
      // moments, the list counting as one.
      const from = y0 + top, q = -from / H, done = stops.at(-1)!, a = q - done, at = clamp(q, 0, done);
      const n = clamp(stops.findLastIndex((v) => v <= at), 0, stops.length - 2), even = part(at, stops[n], stops[n + 1]), t = part(even, HOLD / 2, 1 - HOLD / 2);
      const c = n + mix(smooth(t), even, DRIFT), focus = n + smooth(part(t, 0.24, 0.76));
      const back = part(a, ...END.back) ** 1.4, melt = smooth(part(a, ...END.melt)), soon = clamp(from / H);
      // The heading comes first. Only then is there anything to remember.
      const come = 1 - smooth(part(from / H, 0.02, 0.44));
      // While the chapter arrives, the first moment sits close under the heading and only then settles into its place.
      const high = Math.max(0, H * EYE - items[0].h / 2 - H * 0.07) * smooth(part(soon, 0, 0.7));

      // The dark it all hangs in. It ends as the page of the photos.
      const sky = [...look.sky].map((v) => hex(v).map((x) => x * (look.day ? 1 : 0.42)) as [number, number, number]);
      const rgb = (v: string) => v.match(/\d+/g)!.map(Number) as [number, number, number];
      const shade = mixRgb(rgb(mixRgb(sky[items[n].tint], sky[(items[n + 1] ?? items[n]).tint], smooth(even))), hex(look.paper), (look.day ? 0.5 : 0.75) * melt);
      color = shade;
      if (shade !== under) section.style.background = under = shade;
      lit(items[clamp(Math.round(c), 0, end)].el);
      veil = 1 - part(-(y0 + section.offsetTop), 0, s.nav);
      if (heading) heading.style.opacity = part(y0 + topIn(heading, root), s.nav * 0.35, s.nav * 1.1).toFixed(3);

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
            next.lens = createDefocus(next.el, look.day, next.tint, { ahead: lean(fx, fy, 1), behind: lean(rx, ry, rs) });
          }
          next.lens.draw();
          next.key = "?";
        } else if (!camera) camera = paintCamera(u, Math.min(s.dpr, s.wide ? 1.5 : 2), s.sans);
        else if (!camera.ready) {
          camera.draw();
          if (camera.ready) for (const l of camera.layers) {
            l.el.className = "part";
            l.el.style.cssText = `inset:auto;left:0;top:0;max-width:none;width:${l.w * u}px;height:${l.h * u}px;transform-origin:${-l.x * u}px ${-l.y * u}px`;
            if (l.front) glass.after(l.el);
            else glass.before(l.el);
          }
        }
        if (next || !camera?.ready) s.kick();
      }

      const P = Math.max(W, H * 1.25), middle = Math.max(from, 0) + H * EYE - high, pane = Math.max(0, y0 + section.offsetTop);
      // Sideways there is less room on a phone, and the text is as wide as the window.
      const room = W * clamp((W - 340) / 700, 0.32, 1);
      // Once the view is nothing but light, the glass takes it over: it lies under this sheet, which goes.
      const taken = smooth(part(a, END.melt[1] - 0.12, END.melt[1]));
      section.style.opacity = taken ? (1 - taken).toFixed(3) : "";
      const words: Shot["words"] = [];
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
        let x = track(sx, ex, 0) * far, y = track(sy, ey, 0, -H * 0.45) * far, size = (d < 0 ? mix(fs, 1, smooth(e)) : mix(1, rs, smooth(go))) * far;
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
        const soft = Math.max(along(side.soft, sharp < 1 ? sharp ** 1.5 : sharp), 2.6 * (1 - come), 4 * smooth(part(a, 0.04, END.melt[1])));
        if (a < 0) slip(o, i, blur);
        light?.move(i, W / 2 + x * 0.6, py - pane, Math.abs(d));
        const gone = seen < 0.01 || d < -1.9;
        const hang = `perspective(${P.toFixed(0)}px) translate3d(${(x * deep).toFixed(1)}px,${(y * deep).toFixed(1)}px,${(P * (1 - deep)).toFixed(1)}px) rotateY(${turn.toFixed(3)}deg)`, css = `translateY(${(-o.h / 2 - high).toFixed(1)}px) ${hang}`;
        if (taken && !gone && o.lens?.ready) {
          const { head, pad, w, h, views } = o.lens;
          // From the middle of the element, which it turns around.
          const m = new DOMMatrix().translate(o.left + o.w / 2, H / 2 + o.h / 2).multiply(new DOMMatrix(css));
          words.push({ views, m, box: [head.offsetLeft - pad - o.w / 2, head.offsetTop - pad - o.h / 2, w, h], soft, seen });
        }
        // The small print goes first and comes last.
        const show = gone ? 0 : seen * come, print = (1 - smooth(part(Math.max(blur, part(a, 0, 0.3)), 0.1, 0.62))) * part(come, 0.4, 1), key = `${css}${soft.toFixed(3)}${show.toFixed(3)}${print.toFixed(3)}`;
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
        const rise = (0.45 - part(q, done - 0.3, done + 0.4)) * H * 0.1;
        list.style.transform = `translateY(${(-list.offsetHeight / 2 + rise + (1 - enter) * H * 0.07).toFixed(1)}px) scale(${size.toFixed(4)})`;
        list.style.opacity = (enter * (1 - smooth(part(a, 0.1, 0.4)))).toFixed(3);
        list.style.filter = enter < 1 ? `blur(${((1 - enter) * 6).toFixed(1)}px)` : "";
        list.style.pointerEvents = enter > 0.9 && a < 0.2 ? "" : "none";
      }
      light?.show(smooth(1 - soon) * (1 - melt));

      /* ---------- the lens, and the camera around it ---------- */
      const among = part(a, ...END.among), spot = hero();
      shot = null;
      dark = null;
      if (taken && among < 1 && camera?.ready && spot) {
        // It starts past the corners of the window, off to one side: the edge comes in from there first.
        const close = part(a, ...END.close), shut = glide(close, 0.3), turn = smooth(part(a, ...END.turn)), off = glide(among, 0.3) ** 1.5;
        const X = W * (s.wide ? 0.6 : 0.56), Y = H * 0.53, x0 = W * 0.5, y0 = H * 0.5, R0 = Math.hypot(W, V) * 0.62;
        // The whole of it is about nine by six. In the end it fits behind the photo.
        const small = Math.min(spot.w / 9.6, spot.h / 6.2), lean = Math.sin(Math.PI * shut), over = smooth(among);
        const R = Math.exp(mix(mix(Math.log(R0), Math.log(u), shut), Math.log(small), off));
        const x = mix(mix(x0, X, smooth(shut)) + lean * W * 0.1, spot.x + spot.w / 2 + small * 0.6, over), y = mix(mix(y0, Y, shut) - lean * H * 0.09, spot.y + spot.h / 2 + small * 0.1, over);
        // Each layer stands on its own distance from the body, so going around it shows how deep the lens is.
        const angle = (0.1 * (1 - shut) + turn * (s.wide ? 0.36 : 0.24)) * (1 - 0.6 * over), eye = 9 * R, cos = Math.cos(angle), sin = Math.sin(angle);
        const at = (out: number) => {
          const z = out * R * 0.5, near = eye / (eye - z * cos);
          return { x: x + z * sin * near, near };
        };
        const front = at(1);
        shot = {
          x: front.x, y, R: R * front.near, slim: cos, x0, y0, R0, yaw: 0.9 * (1 - shut) - 1.3 * turn, bend: smooth(part(a, ...END.bend)), glass: smooth(part(close, 0.06, 0.62)), red: smooth(part(a, ...END.red)),
          color: rgb(shade), words,
        };
        for (const l of camera.layers) l.el.style.transform = `translate3d(${(x + l.x * u).toFixed(2)}px,${(y + l.y * u).toFixed(2)}px,0) perspective(${eye.toFixed(0)}px) rotateY(${angle.toFixed(4)}rad) translateZ(${(l.out * R * 0.5).toFixed(2)}px) rotate(${(l.turn * (0.4 + shut)).toFixed(4)}rad) scale(${(R / u).toFixed(4)})`;
        // Behind the menu the camera itself is in the shade, or its metal would be as light as the words.
        const side = x - 4.82 * R, right = x + 3.5 * R, roof = y - 2.45 * R, low = Math.min(y + 2.55 * R, s.nav * 2.4), shady = smooth(part(close, 0.16, 0.5)) * (1 - smooth(part(roof, ...(look.day ? [s.nav * 0.15, s.nav * 0.75] : [s.nav * 0.6, s.nav * 1.4]) as [number, number])));
        cover.style.cssText = `opacity:${shady.toFixed(3)};height:${Math.max(0, low).toFixed(1)}px;--side:${side.toFixed(1)}px;--end:${right.toFixed(1)}px`;
        dark = (px, py) => shady > 0.5 && px > side + 50 && px < right - 50 && py < low - 14 && (shot!.glass > 0.5 || Math.hypot(px - x, py - y) > R);
        // Without 3D the glass is drawn in home.css.
        glass.style.cssText = s.deep ? "" : `--x:${front.x.toFixed(1)}px;--y:${y.toFixed(1)}px;--r:${shot.R.toFixed(1)}px`;
      }
      rig.style.visibility = shot ? "visible" : "hidden";
    },
  };
}
