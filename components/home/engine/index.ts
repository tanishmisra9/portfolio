import { gliding } from "@/lib/glide";
import type { SkillGroup } from "../content";
import { createDrive } from "./drive";
import type { Deep, Pause } from "./gl";
import { createGuide } from "./guide";
import { createHearing } from "./hear";
import { clamp, follow, hex, mix, mixRgb, part, smooth, type RGB } from "./math";
import { createNav } from "./nav";
import { DAY, NIGHT } from "./palette";
import { createCandle } from "./scenes/candle";
import { createCoffee } from "./scenes/coffee";
import { createFooter } from "./scenes/footer";
import { createLiquid } from "./scenes/liquid";
import { createName } from "./scenes/name";
import { createPhotos } from "./scenes/photos";
import { createPile } from "./scenes/pile";
import { createSheets } from "./scenes/sheets";
import { createSkills } from "./scenes/skills";
import { createFloor } from "./scenes/floor";
import { createLap } from "./scenes/lap";
import { createTelogify } from "./scenes/telogify";
import { createToyota } from "./scenes/toyota";
import { createWall } from "./scenes/wall";
import { show, wipe, type Stage } from "./stage";
import { buildTimeline, F, HEAD, samePlace, toF, WALL, Z, type StopId } from "./timeline";

export interface EngineOptions {
  skills: SkillGroup[];
  /** What a person writes on the car screen. */
  steps: readonly string[];
  still: boolean;
}

/**
 * Runs the page: measures it, listens, and draws one frame at a time for as long as something moves. Everything it starts
 * is tied to one AbortController and ends with `destroy()`.
 */
export function createEngine(root: HTMLElement, { skills: groups, steps, still }: EngineOptions) {
  // Without it (Safari before 16) the drawings fail halfway down. The plain page does not need it.
  if (!("roundRect" in CanvasRenderingContext2D.prototype)) throw new Error("home: this browser is too old for the drawings");
  const life = new AbortController(), { signal } = life;
  const el = (name: string) => {
    const e = root.querySelector<HTMLElement>(`[data-el="${name}"]`);
    if (!e) throw new Error(`home: no [data-el=${name}]`);
    return e;
  };
  const paper = (name: string) => {
    const c = (el(name) as HTMLCanvasElement).getContext("2d");
    if (!c) throw new Error("home: no 2D canvas");
    return c;
  };
  const track = el("track"), stage = el("stage"), headline = el("f1").querySelector("h2")!, slot = el("deep"), land = paper("land");
  const night = () => document.documentElement.classList.contains("dark");
  const s: Stage = {
    root, el, W: 0, H: 0, V: 0, dpr: 1, wide: false, nav: 81, unit: 1, edge: 24, col: 24, look: night() ? NIGHT : DAY, still, time: 0, r: 0, u: 0, f: 0, dr: 0,
    tl: buildTimeline({ season: 1.36, quotes: [], index: 4, sheets: { projects: 0, journey: 1 }, shot: 0, photos: 1.4, kinds: groups.length }),
    pointer: null, sans: getComputedStyle(root).fontFamily, back: paper("back"), mid: paper("mid"), front: paper("front"), deep: false, lens: false, kick,
  };

  /* The color under everything. Outside the F1 part it changes only where a scene covers it. */
  const grounds = () => ([[0, "paper"], [3.6, "paper"], [3.61, "red"], [7, "red"], [7.01, "room"], [9.95, "room"], [10.5, "road"], [12.285, "road"], [12.295, "skills"], [30, "skills"]] as const).map(([u, k]) => [u, hex(s.look[k])] as [number, RGB]);
  let table = grounds();
  const ground = (u: number) => {
    let i = 0;
    while (i < table.length - 2 && table[i + 1][0] < u) i++;
    return mixRgb(table[i][1], table[i + 1][1], part(u, table[i][0], table[i + 1][0]));
  };

  const drive = createDrive(s), name = createName(s), wall = createWall(s), liquid = createLiquid(s), pile = createPile(s, liquid);
  const telogify = createTelogify(s, drive, liquid), lap = createLap(s), floor = createFloor(s), coffee = createCoffee(s, liquid, pile), candle = createCandle(s, ground), toyota = createToyota(s, ground, steps);
  const skills = createSkills(s, groups), sheets = createSheets(s), photos = createPhotos(s, signal), footer = createFooter(s, land);
  const menu = createNav(s, wall, liquid, pile, toyota, sheets), figures = [...lap.figures, ...coffee.figures];
  const hearing = createHearing(s, { drive, name, liquid, pile, figures, skills, footerText: footer.text }, signal);
  const top = () => root.getBoundingClientRect().top + scrollY;
  const guide = createGuide(s, { signal, top });

  let deep: Deep | null = null, melts = 0, frame = 0, last = 0, turned = 0, background = "", closed = false, laid = false, settled = "";

  function kick() {
    if (!frame && laid && !closed) frame = requestAnimationFrame(tick);
  }

  /** Where the reader is, in screens. With reduced motion, the nearest place worth resting at. */
  const wanted = () => {
    const { tl } = s, w = clamp(-track.getBoundingClientRect().top / s.H, 0, tl.length);
    if (!still) return w;
    if (w > tl.index.from && w < tl.index.full - 0.03) return groups.length ? tl.kindAt(groups.length - 0.5) : tl.stop.toyota;
    if (w >= tl.index.full - 0.03 && w <= tl.index.end + 0.02) return w;
    if (w > tl.index.end + 0.02 && w < tl.index.end + 1.1) return tl.index.end + 1;
    return tl.rests.reduce((a, b) => (Math.abs(b - w) < Math.abs(a - w) ? b : a));
  };

  /**
   * Once the coffee has come, the way back is simpler than the way in: it drains off the page in step with the scroll, and
   * any ice still there drops out through the bottom.
   */
  const drain = () => {
    const { u, r, dr, tl } = s;
    turned = dr < 0 ? Math.min(0, turned) + dr : dr > 0 ? Math.max(0, turned) + dr : turned;
    if (u >= Z.coffee[1] || (u <= Z.lean[0] && !pile.any())) {
      liquid.homeward = false;
      return;
    }
    if (!liquid.homeward && (turned < -0.03 || u <= Z.lean[0]) && r < tl.coffeeLine + 0.05 && liquid.amount >= 0.6) {
      liquid.homeward = true;
      liquid.cap = liquid.amount;
      pile.drain();
    } else if (liquid.homeward && u > Z.lean[0] && turned > 0.03 && (liquid.cap < 0.6 || liquid.drained() < 0.1 || liquid.drained() > 0.97)) {
      const back = liquid.drained() > 0.97 && liquid.cap >= 0.6;
      liquid.homeward = false;
      if (back) pile.settle();
    }
  };

  const seat = (r: number) => {
    const { tl } = s;
    s.dr = r - s.r;
    s.r = r;
    s.u = tl.toU(r);
    s.f = toF(r);
  };

  function tick(now: number) {
    frame = 0;
    const dt = clamp((now - last) / 1000 || 0.016, 0.001, 0.05);
    last = now;
    if (!still) s.time += dt;
    // Another screen can be sharper at the same size, and no event says so.
    if (sharpness() !== s.dpr) resized();
    let busy = guide.step(now, dt);
    const goal = wanted(), before = s.r, was = s.u;
    // The sheets are part of the page and move with it, so what is drawn on them must not lag behind. In the story the view
    // stands still and only the camera moves: it has some weight, like the rest of the page.
    const story = s.tl.index.full + sheets.from;
    const direct = part(goal, s.tl.index.full - 0.5, s.tl.index.full) * (1 - part(goal, story, story + 0.3)) * (1 - part(goal, s.tl.index.end + 1, s.tl.index.end + 1.4));
    let r = Math.abs(goal - before) > 2 || still ? goal : before + (goal - before) * Math.max(direct, follow(dt, goal > 1.4 + WALL && goal < 3.6 + WALL ? 9 : 16));
    // The camera's flight is something to watch: a flick plays it through and does not jump over it. The further behind, the
    // faster: a fixed speed trailed the hand on every quick scroll, which felt like lag.
    const flight = (at: number) => at > story && at < s.tl.index.end + 1.3;
    if (!still && !gliding && flight(before) && flight(goal) && Math.abs(goal - before) < 5) {
      const most = (3 + 9 * Math.abs(goal - before)) * dt;
      r = before + clamp(r - before, -most, most);
    }
    if (Math.abs(goal - r) < 0.0006) r = goal;
    seat(r);
    if (r !== goal) busy = true;

    if (skills.step(dt, deep)) busy = true;
    for (const o of figures) if (o.step(dt)) busy = true;
    if (r < HEAD + 0.07) name.step(dt);
    drive.step(dt);
    if (s.u > 0.5 && s.u < 5) deep?.parts.car?.step(dt);
    else deep?.parts.car?.smoke.clear();
    if (!still) drain();
    coffee.step(dt);
    if (s.u > 3.5 && s.u < Z.coffee[1]) {
      if (still) {
        // Working out where the ice lies takes a while, and a moving mouse asks for frames too.
        const here = `${s.u} ${liquid.amount}`;
        if (here !== settled) pile.settle();
        settled = here;
      } else if ((was < 3.5 && s.u > 4.4) || was > Z.coffee[1]) {
        liquid.homeward = false;
        pile.settle();
      } else if (pile.step(dt, s.dr)) busy = true;
    } else {
      pile.clear();
      settled = "";
      // A fast scroll up leaves before the coffee has drained. It must not be there the next time.
      if (s.u <= 3.5) liquid.empty();
    }

    if (draw()) busy = true;
    // Drawing is what tells a figure to start.
    if (figures.some((o) => o.k < o.to)) busy = true;
    hearing.step(dt, deep);
    if (hearing.busy) busy = true;
    if (busy && !still) kick();
    else hearing.hush();
  }

  /** Draws the page as it is now. Returns whether something on it moves by itself. */
  function draw(): boolean {
    const { r, u, f, tl, still: rest } = s, go = part(f, ...F.go);
    // The zoom fills the page a little before it ends. Without a car behind it, nothing would show for the rest of it.
    const opened = F.zoom[1] - (s.deep ? 0 : 0.22);
    let moves = false;
    const color = u >= 15.2 ? (r > tl.index.full - 0.02 ? s.look.paper : s.look.skills) : r < HEAD || f <= opened ? s.look.paper : u < 7 ? s.look.red : ground(u);
    if (color !== background) stage.style.background = background = color;

    // The name, "really really like f1", the candle and the car screen share the canvas at the back.
    const parts = deep?.parts, inWall = r >= HEAD && f < opened, inCandle = candle.on(), inToyota = u >= Z.dash[0] && u < Z.fall[1], inLap = lap.on(), onFloor = floor.on();
    // The first 3D frames can take a moment to reach the screen. Until then the name also stays here, or it would blink.
    const flat = r < HEAD && (!parts?.melt || melts < 6);
    if (show(s.back.canvas, flat || inWall || (inCandle && u >= Z.coffee[1]) || inToyota || inLap || onFloor)) wipe(s, s.back);
    // Also further down: without 3D nothing else takes the opening line away after a jump.
    if (flat || !parts?.melt) name.draw(false);
    const melt = parts?.melt ? name.draw(true) : null;
    if (melt) melts++;
    if (r < HEAD) moves = true;
    if (inWall && wall.draw()) moves = true;
    if (inCandle && u >= Z.coffee[1] && candle.draw(s.back)) moves = true;
    if (onFloor) floor.draw();
    if (inLap && lap.draw()) moves = true;
    if (inToyota && toyota.draw()) moves = true;
    root.toggleAttribute("data-front", f < opened);

    // One 3D scene at a time.
    const inCar = f > F.zoom[0] + 0.2 && go < 1 && u < Z.lean[1], inKeys = groups.length > 0 && u > Z.keyIn[0] && u < Z.drop[1];
    const inLiquid = (u > Z.coffee[0] || (liquid.homeward && liquid.cap > 0.05 && u > Z.lean[0]) || (liquid.amount > 0.05 && u > 3.5)) && u < Z.coffee[1];
    // Past that the floor is one plain color, so the car is not drawn, but what it wiped off stays off.
    if (go >= 1) drive.wake = 1.05 + 0.75 * smooth(part(f, mix(...F.go, 0.55), F.up[0]));
    if (show(slot, !!melt || (!!parts && ((inCar && !!parts.car) || (inLiquid && !!parts.brew) || (inKeys && !!parts.keys)))) && deep) {
      if (melt) deep.draw.melt(melt);
      else if (inCar) deep.draw.car();
      else if (inLiquid) deep.draw.brew(coffee.look());
      else deep.draw.keys();
    }
    if (inCar && s.deep) moves = true;

    // Without the car the headline has the floor to itself: it crosses it with the scroll, until Telogify comes.
    const [from, out] = s.deep ? [2.95, F.go[0]] : [opened - 0.05, F.go[0] + 0.25];
    if (show(el("f1"), f > from && f < out + 0.12)) {
      el("f1").style.opacity = String(part(f, from, from + 0.2) * (1 - part(f, out - 0.12, out + 0.1)));
      headline.style.transform = `translateY(${(mix(0.62, -0.04, part(f, from, out + 0.1)) * s.H).toFixed(1)}px)`;
    }
    telogify.draw();
    lap.drawText(s.dr < 0);

    const icy = pile.any(), pouring = u > 3 && (u > Z.lean[0] || icy) && (u < Z.coffee[0] || (liquid.homeward && u < 7));
    root.toggleAttribute("data-pour", pouring);
    if (show(s.mid.canvas, u > 3 && (u > Z.lean[0] || icy) && u < Z.coffee[1])) {
      wipe(s, s.mid);
      // Ice that is still leaving never hangs over the figures above.
      const from = tl.toR(Z.lean[0]);
      s.mid.canvas.style.opacity = part(r, from - 0.8, from - 0.25).toFixed(2);
      if (inLiquid) {
        coffee.draw();
        // It comes up while the last of the coffee is still there, so in front of it.
        if (inCandle) candle.draw(s.mid);
        moves = true;
      } else {
        show(s.front.canvas, false);
        pile.draw(s.mid);
      }
    } else show(s.front.canvas, false);
    coffee.drawLine(inLiquid);
    coffee.drawFacts(s.dr < 0);
    candle.drawText();
    toyota.drawText();
    skills.draw();
    // Things that are fun to tap quickly. Three taps anywhere else play a team radio clip.
    stage.toggleAttribute("data-taps", skills.on() || r < HEAD || inLiquid);
    sheets.draw();
    // The glass is one layer of the camera. The canvas moves in there for as long as that lasts.
    const inGlass = !!parts?.glass && !!sheets.shot && !!sheets.view, home = inGlass ? sheets.view! : slot, picture = deep?.canvas;
    if (picture && picture.parentElement !== home) home.append(picture);
    if (inGlass) deep!.draw.glass(sheets.shot!);
    photos.draw(s.lens ? sheets.shot?.eye : undefined);
    footer.draw();
    menu.draw();
    return moves && !rest;
  }

  /* ---------- size ---------- */
  /** Work that takes a while is done in slices, and dropped when the window changes again. */
  let work = 0, workTimer = 0, layouts = 0;
  const slices = (id: number | null): Pause => () =>
    new Promise((go, stop) => {
      setTimeout(() => (closed || (id !== null && id !== work) ? stop(new DOMException("no longer wanted", "AbortError")) : go()));
    });
  const dropped = (e: unknown) => {
    if (!(e instanceof DOMException && e.name === "AbortError")) throw e;
  };
  const rebuild = () => {
    const id = ++work, pause = slices(id);
    clearTimeout(workTimer);
    workTimer = window.setTimeout(async () => {
      try {
        wall.build();
        await pause();
        await pile.build(pause);
        await floor.build(pause);
        s.kick();
        await deep?.resize(pause);
        s.kick();
      } catch (e) {
        dropped(e);
      }
    }, laid ? 180 : 0);
  };

  const sharpness = () => Math.min(2, devicePixelRatio || 1);
  /** Measures and places everything. Cheap enough to run while the window is being dragged. */
  function layout() {
    layouts++;
    // It may be on its way to a place in the old timeline.
    guide.stop();
    const old = s.tl.marks, at = laid ? clamp((scrollY - top()) / s.H, 0, s.tl.length) : null;
    s.W = root.clientWidth;
    s.H = el("small").offsetHeight;
    s.V = el("large").offsetHeight;
    // The same test as in home.css.
    s.wide = matchMedia("(min-aspect-ratio: 105/100)").matches;
    s.dpr = sharpness();
    s.unit = Math.min(s.W, s.H * 0.6);
    s.nav = document.querySelector<HTMLElement>("[data-site-header]")?.offsetHeight ?? 81;
    s.edge = el("telogify-before").offsetLeft;
    s.col = el("hero-text").offsetLeft;
    for (const c of [s.back, s.mid, s.front]) {
      c.canvas.width = s.W * s.dpr;
      c.canvas.height = s.V * s.dpr;
    }
    const season = telogify.layout(), index = sheets.layout(), height = photos.layout(index.shot > 0);
    s.tl = buildTimeline({ season, quotes: telogify.reads(), index: index.length, sheets: index.at, shot: index.shot, photos: height, kinds: groups.length });
    const { tl, H } = s;
    track.style.height = `${tl.length * H + s.V}px`;
    sheets.place(tl.index.full * H);
    for (const a of track.querySelectorAll<HTMLElement>("[data-stop]")) a.style.top = `${tl.stop[a.dataset.stop as StopId] * H}px`;
    // Where the sections begin, for the way back up (up-link.tsx). A section this page does not have is left out.
    const names = { top: "Top", f1: "F1", telogify: "Telogify", coffee: "Coffee", candle: "Candle", toyota: "Toyota", skills: "Skills", projects: "Projects", journey: "How I got here", photos: "Photos" } as const;
    root.dataset.stops = JSON.stringify((Object.keys(names) as (keyof typeof names)[])
      .filter((id) => (id !== "skills" || groups.length) && (id !== "photos" || root.querySelector("[data-el=wall] [data-ratio]")))
      .map((id) => [names[id], Math.round(tl.stop[id] * H + top()), id]));
    name.layout();
    wall.layout();
    coffee.layout();
    lap.layout();
    candle.layout();
    toyota.layout();
    skills.layout();
    pile.layout();
    footer.layout();
    menu.layout();
    photos.tabStops();
    // The reader stays with what they were reading.
    if (at !== null && at > 0) {
      const r = samePlace(at, old, tl.marks);
      if (Math.abs(r * H + top() - scrollY) > 1) scrollTo({ top: r * H + top(), behavior: "instant" });
    }
    seat(wanted());
    s.dr = 0;
    settled = "";
    if (s.u > 3.6 && s.u < Z.coffee[1]) pile.settle();
    rebuild();
    laid = true;
  }

  const resized = () => {
    // On the way out of the page the observer reports a size of nothing.
    if (!root.isConnected || !root.clientWidth) return;
    if (root.clientWidth === s.W && el("small").offsetHeight === s.H && el("large").offsetHeight === s.V && sharpness() === s.dpr) return;
    again();
  };
  const again = () => {
    layout();
    draw();
    s.kick();
    goLens();
  };

  /* ---------- 3D ---------- */
  /** Loads after the first view. Without WebGL, or once the browser takes it away, the page goes on without. */
  async function goDeep() {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "low-power" });
    if (!context) return;
    let made: Deep | null = null;
    // Leaving while the code below is still on its way must not keep the context: browsers allow only a few.
    signal.addEventListener("abort", () => {
      canvas.remove();
      if (!made) context.getExtension("WEBGL_lose_context")?.loseContext();
    });
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      if (!made || deep !== made || closed) return;
      deep = null;
      melts = 0;
      s.deep = s.lens = false;
      photos.tabStops();
      root.removeAttribute("data-lens");
      made.dispose(true);
      canvas.remove();
      root.toggleAttribute("data-flat", true);
      s.kick();
    }, { signal });
    canvas.addEventListener("webglcontextrestored", () => {
      // The browser is ready for 3D again, but in this canvas. A new one takes over, so this one lets go.
      context.getExtension("WEBGL_lose_context")?.loseContext();
      void goDeep();
    }, { signal });
    try {
      const { createDeep } = await import("./gl");
      if (closed) return;
      made = await createDeep(s, context, name.letters, drive, groups);
      slot.append(canvas);
      deep = made;
      const before = layouts;
      await made.build(slices(null));
      if (deep !== made) return;
      if (before !== layouts) await made.resize(slices(null));
      s.deep = true;
      root.toggleAttribute("data-flat", false);
      s.kick();
      goLens();
    } catch (e) {
      if (closed || deep !== made) return;
      deep?.dispose();
      deep = null;
      canvas.remove();
      s.kick();
      console.warn("home: running without 3D", e);
    }
  }

  /** The camera, once the rest of the 3D is there and the window has room for it. Without it the words only fade. */
  function goLens() {
    const made = deep;
    if (!made || !s.deep || s.lens || !s.tl.shot) return;
    made.lens(slices(null)).then(() => {
      if (deep !== made) return;
      s.lens = true;
      // The rows slide differently from here on, so other photos may be the ones to stop at.
      photos.tabStops();
      root.toggleAttribute("data-lens", true);
      s.kick();
    }, (e) => console.warn("home: running without the camera", e));
  }

  /* ---------- hands ---------- */
  let press: { x: number; moved: number } | null = null;
  const local = (e: { clientX: number; clientY: number }) => {
    const b = stage.getBoundingClientRect();
    return [e.clientX - b.left, e.clientY - b.top] as const;
  };
  const onControl = (e: Event) => !!(e.target as Element).closest("a,button");
  /** A finger moves what it can see, and what the name reaches for. */
  const seek = (x: number, y: number) => {
    if (s.r < HEAD) s.pointer = { x, y };
    name.dent(x, y);
    s.kick();
  };
  const release = () => {
    s.pointer = null;
    skills.letGo();
    s.kick();
  };
  let releaseTimer = 0;
  const listen = <K extends keyof HTMLElementEventMap>(names: K[], f: (e: HTMLElementEventMap[K]) => void) => {
    for (const n of names) stage.addEventListener(n, f as EventListener, { signal, passive: true });
  };
  let pressed = false;
  listen(["pointerdown"], (e) => {
    const [x, y] = local(e);
    press = { x: e.clientX, moved: 0 };
    if (!onControl(e)) seek(x, y);
    if (!onControl(e)) name.poke(x, y);
    // A mouse button is felt as it goes down: on letting go it is late, and has no weight.
    pressed = !onControl(e) && e.pointerType === "mouse" && e.button === 0 && name.pulse(x, y);
    coffee.poke(x, y);
  });
  // A tap, not the start of a swipe, presses on the names.
  let answered = false;
  listen(["click"], (e) => {
    if (onControl(e)) return;
    const at = local(e);
    answered = pressed || name.pulse(...at) || name.inPool(...at);
    s.kick();
  });
  // The names and the pool below answer for themselves, and a key of the keyboard has its own press. Every other click, and
  // every link and button, is heard as a small touch. On the document: the story lets clicks through, to what is not ours.
  document.addEventListener("click", (e) => {
    if (onControl(e) || (!answered && skills.finger < 0)) hearing.tap((local(e)[0] / s.W) * 2 - 1);
    answered = false;
  }, { signal, passive: true });
  listen(["pointermove"], (e) => {
    const [x, y] = local(e);
    if (press) {
      const dx = e.clientX - press.x;
      press.x = e.clientX;
      press.moved += Math.abs(dx);
      if (s.f > 3.1 && s.f < F.go[0]) drive.turnTo += dx * 0.011;
      if (press.moved > 6 && e.pointerType !== "mouse") seek(x, y);
    }
    if (e.pointerType === "mouse") {
      seek(x, y);
      skills.feel(deep, x, y);
    }
    coffee.poke(x, y);
  });
  listen(["pointerleave"], (e) => {
    if (e.pointerType === "mouse") release();
  });
  // Touch events keep coming while the page scrolls, so a scrolling thumb still plays the keys.
  listen(["touchstart", "touchmove"], (e) => {
    clearTimeout(releaseTimer);
    const [x, y] = local(e.touches[0]);
    skills.feel(deep, x, y);
    if (!onControl(e)) seek(x, y);
  });
  listen(["touchend", "touchcancel"], () => {
    clearTimeout(releaseTimer);
    releaseTimer = window.setTimeout(release, 90);
  });
  for (const n of ["pointerup", "pointercancel"]) addEventListener(n, () => {
    if (!press) return;
    press = null;
    drive.turnTo = Math.round(drive.turnTo / (Math.PI * 2)) * Math.PI * 2;
    s.kick();
  }, { signal });

  /* ---------- keyboard ---------- */
  /** Tab reaches links that are not on the screen yet. The page goes to where they are. */
  const stopOf = (e: Element): number | null => {
    const { tl } = s, home = e.closest<HTMLElement>("[data-el]")?.dataset.el;
    if (home === "season-page" || home === "season") return F.up[1] + WALL + tl.season;
    if (home === "candle") return tl.hold.candle[0] + 1.65;
    if (home === "payoff") return tl.hold.payoff[0] + 1.3;
    if (home === "photos-all") return tl.index.end + 1 + tl.photos;
    if (home === "wall") return photos.stopAt(e);
    if (e.closest('[data-sheet="journey"]')) return sheets.stopAt(e);
    if (e.closest('[data-el="contact"]')) return tl.stop.contact;
    return null;
  };
  root.addEventListener("focusin", (e) => {
    const target = e.target as Element, r = stopOf(target);
    // A section that a jump just went to is where it should be.
    if (!target.matches(":focus-visible") || target.matches('[tabindex="-1"]')) return;
    if (r === null) {
      // The browser brings these into view, but not always all of them, and not clear of the menu bar.
      if (target.closest("[data-sheet]")) requestAnimationFrame(() => {
        const b = target.getBoundingClientRect();
        if (b.top < s.nav || b.bottom > s.H) target.scrollIntoView({ block: "center", behavior: "instant" });
      });
      return;
    }
    if (Math.abs(r - s.r) < 0.01) return;
    guide.stop();
    const go = () => scrollTo({ top: r * s.H + top(), behavior: "instant" });
    go();
    // The browser may scroll by itself after this event.
    requestAnimationFrame(go);
  }, { signal });

  const goTo = (id: StopId) => {
    scrollTo({ top: s.tl.stop[id] * s.H + top(), behavior: "instant" });
    seat(wanted());
    draw();
    s.kick();
    // Tab and screen readers go on from here.
    const section = root.querySelector<HTMLElement>(`[data-sheet="${id}"]`) ?? el(id === "top" ? "hero" : id === "coffee" ? "coffee-line" : id);
    section.tabIndex = -1;
    setTimeout(() => section.focus({ preventScroll: true }));
  };

  return {
    /** Call once fonts are ready. Places the reader, draws, then loads the rest. */
    start() {
      let hash = "" as StopId;
      try {
        hash = decodeURIComponent(location.hash.slice(1)) as StopId;
      } catch {
        // Somebody's broken link. It opens at the top.
      }
      const anchor = hash ? document.getElementById(hash) : null;
      const sent = anchor && hash in s.tl.stop && (scrollY === 0 || Math.abs(anchor.getBoundingClientRect().top) < 8);
      layout();
      name.start();
      if (sent) goTo(hash);
      else draw();
      last = performance.now();
      s.kick();
      addEventListener("scroll", s.kick, { passive: true, signal });
      document.addEventListener("visibilitychange", () => {
        hearing.sleep(document.hidden);
        s.kick();
      }, { signal });
      for (const n of ["click", "touchend", "keydown"]) addEventListener(n, hearing.wake, { capture: true, passive: true, signal });
      // They may have come here by a link on another page of the site.
      if (navigator.userActivation?.hasBeenActive) void hearing.wake();
      const size = new ResizeObserver(resized);
      size.observe(root.querySelector('[data-el="small"]')!);
      size.observe(root.querySelector('[data-el="large"]')!);
      const theme = new MutationObserver(() => {
        const look = night() ? NIGHT : DAY;
        if (look === s.look) return;
        s.look = look;
        table = grounds();
        background = "";
        // In sight, the ice is redrawn at once, under the cover of the switch. Elsewhere it can wait its turn.
        const near = s.u > 3.4 && s.u < Z.coffee[1];
        void pile.build(near ? async () => {} : slices(work)).then(() => s.kick()).catch(dropped);
        draw();
        s.kick();
      });
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      signal.addEventListener("abort", () => {
        size.disconnect();
        theme.disconnect();
      });
      void goDeep();
    },
    /** The letters have changed: measure everything again. */
    refit() {
      if (!closed && root.clientWidth) again();
    },
    destroy() {
      if (closed) return;
      closed = true;
      work++;
      cancelAnimationFrame(frame);
      clearTimeout(workTimer);
      clearTimeout(releaseTimer);
      life.abort();
      hearing.close();
      menu.destroy();
      deep?.dispose();
      deep = null;
      // The next engine starts without 3D, and may stay without.
      root.toggleAttribute("data-flat", true);
    },
  };
}
export type Engine = ReturnType<typeof createEngine>;
