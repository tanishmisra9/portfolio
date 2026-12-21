import { BUILD_GROUP, BUILD_PHASE, move, type BuildGroupState, type BuildPhase } from "@/lib/state-machines";

/**
 * The "agents build the page" effect. One fixed canvas draws everything that isn't the page (cursors, selection boxes,
 * size labels, guides); the page itself is ordinary HTML whose pieces ("leaves") are uncovered with inline
 * opacity / clip-path while a box is drawn over them, then cleaned. Rects are read live every frame, so scrolling and
 * resizing mid-build need no handling. The frame loop stops when nobody is working.
 */

type Rect = { x: number; y: number; w: number; h: number };
type Tool = "arrow" | "cross" | "text" | "resize";
type Agent = {
  x: number;
  y: number;
  color: string;
  tool: Tool;
  busy: boolean;
  /** Pieces done so far: the next one goes to whoever has done least. */
  work: number;
  /** When it last finished something. */
  freeAt: number;
  /** Where it's heading when it has no job. */
  path: { x0: number; y0: number; x1: number; y1: number; t0: number; dur: number; bend: number } | null;
};
/**
 * text: typed (headings, tagline). soft: an outline, then the text blurs in. box: a solid block, then the piece blurs in.
 * name: a solid block that clears left to right while the letters slide in, one after another.
 */
type Kind = "text" | "soft" | "box" | "name";
type Leaf = {
  el: HTMLElement;
  kind: Kind;
  group: Group;
  readyAt: number;
  /** Starts only once this one is done (a card's contents wait for the card). */
  after?: Leaf;
  /** Duplicated from this neighbour instead of drawn from a corner. */
  from?: HTMLElement;
  started: boolean;
  done: boolean;
};
type Job = { leaf: Leaf; agent: Agent; x0: number; y0: number; bend: number; t0: number; travel: number; draw: number; reveal: number };
type Copy = { group: Group; ghost: HTMLElement; agent: Agent; dx: number; dy: number; t0: number };
type Group = { el: HTMLElement; state: BuildGroupState; opening: boolean; leaves: Leaf[]; /** Real time it came on screen. */ since: number; /** Show time it started building. */ begun: number };

const COLORS = ["#ff7a8a", "#45d6a4", "#ffc24d", "#b18cff", "#58c4f6", "#ff9f5a", "#f58be0", "#5fe0d0"];
/** The same hues, deep enough for thin lines and white label text on the light page. */
const INKS = ["#d0304c", "#0b7f5a", "#a05a00", "#7a4be0", "#1570b0", "#b84a08", "#b02f98", "#0b7874"];
const RED = "#ff4a4a";
const FONT = '500 11px system-ui, -apple-system, sans-serif';
/** A cursor with nothing left to do waits this long before it goes. */
const LINGER = 80;
const HOLD = 170; // the finished selection stays this long
const COPY_MS = 420;
const COPY_FADE_MS = 260;
/** A piece nobody has picked up after this long just appears: reading never waits for the show. */
const MAX_WAIT = 900;
/** Real-time limits. The show's own clock slows down with the frame rate, and a struggling device must not hide the page. */
const PIECE_LIMIT = 3000;
const OPENING_LIMIT = 6000;
/** How fast the whole show plays. Every duration in this file is written at 1x. */
const SPEED = 2;
/**
 * The clock only runs faster than SPEED when something would otherwise still be unfinished at the reading line: LINE of
 * the screen from the top going down, the same from the bottom going up.
 */
const MAX_PACE = 14;
const LINE = 0.4;
/** Show time a piece needs from starting to done, roughly. */
const WORK = 1400;
/** Real ms for whatever is already past the line (a jump, a #link). */
const SNAP = 200;
/** Above this pace there's no room for detail: each piece is one block, with one cursor. */
const RUSH = SPEED * 2;
/** The opening, in main's order: empty page, header (its own CSS fade), the guide, the name part by part, the tagline. */
const GUIDE_FROM = 240;
const GUIDE_MS = 300;
const DRAW_FROM = 400;
const PART_GAP = 170;
const TAGLINE_WAIT = 420;
/** One letter sliding in, in real ms. */
const LETTER_MS = 220;
const LETTER_GAP = 45;
const FOOTER = "[data-site-footer]";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const prog = (t: number, from: number, dur: number) => clamp((t - from) / dur, 0, 1);
const inOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const out = (p: number) => 1 - Math.pow(1 - p, 3);
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/** Ink box: a paragraph's element is as wide as its column, its text usually isn't. */
function rectOf(el: HTMLElement, kind: Kind): Rect {
  let r = el.getBoundingClientRect();
  if (kind === "text" || kind === "soft") {
    const range = document.createRange();
    range.selectNodeContents(el);
    const ink = range.getBoundingClientRect();
    if (ink.width) r = ink;
  }
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}

/** The site's load-in (ScrollReveal): blur, slight zoom, fade. Takes over from whatever was hiding the element. */
function comeIn(el: HTMLElement) {
  el.style.removeProperty("opacity");
  return el.animate(
    [
      { opacity: 0, filter: "blur(8px)", scale: 0.98 },
      { opacity: 1, filter: "blur(0px)", scale: 1 },
    ],
    { duration: 600, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
  );
}

/** The name's letters, one after another, from the left. */
function lettersIn(el: HTMLElement) {
  el.style.removeProperty("opacity");
  const letters = [...el.querySelectorAll<HTMLElement>("span")].filter((x) => !x.children.length && x.textContent?.trim());
  return letters.map((x, i) =>
    x.animate([{ opacity: 0, translate: "-20px 0" }, { opacity: 1, translate: "0 0" }], {
      duration: LETTER_MS, delay: i * LETTER_GAP, easing: "ease-out", fill: "backwards",
    }),
  );
}

const shown = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.width > 2 && r.height > 2;
};

export class BuildEngine {
  private phase: BuildPhase = "waiting";
  private groups: Group[] = [];
  private agents: Agent[] = [];
  private pending: Leaf[] = [];
  private jobs: Job[] = [];
  private copies: Copy[] = [];
  /** Groups on screen, waiting for the opening (or for the card they're copied from). */
  private queue: Group[] = [];
  private io: IntersectionObserver | null = null;
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private t = 0;
  private startY = 0;
  private dark = true;
  private pace = SPEED;
  /** An interruption during the opening: run it out at full pace. */
  private hurry = false;
  private lastY = 0;
  private lastScroll = 0;
  /** Scroll speed, px per real second; negative going up. */
  private velocity = 0;
  private up = false;
  private anims: Animation[] = [];
  private vw = 0;
  private vh = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    private onPhase: (p: BuildPhase) => void,
  ) {
    this.ctx = canvas.getContext("2d")!;
  }

  private setPhase(to: BuildPhase) {
    this.phase = move(BUILD_PHASE, this.phase, to);
    this.onPhase(this.phase);
  }
  private setGroup(g: Group, to: BuildGroupState) {
    g.state = move(BUILD_GROUP, g.state, to);
  }

  /** `play: false` (coming back to the page): no cursors, pieces just fade in as they're reached. */
  start(play: boolean) {
    this.resize();
    this.collect();
    this.lastY = window.scrollY;
    window.addEventListener("resize", this.resize);
    window.addEventListener("scroll", this.track, { passive: true });
    document.addEventListener("focusin", this.onFocus);
    this.io = new IntersectionObserver(this.onSeen);
    if (!play) {
      this.setPhase("quiet");
      // The first screen isn't observed (the opening normally reveals it), so it's shown here.
      for (const g of this.groups) {
        if (g.el.dataset.build === "hero") this.finishGroup(g);
        else if (g.opening) this.fadeIn(g);
      }
      this.observe();
      return;
    }
    // The script came so late that the CSS failsafe has already shown the page: leave it alone.
    if (this.groups.some((g) => !g.el.hasAttribute("data-built") && +getComputedStyle(g.el).opacity > 0)) {
      this.setPhase("following");
      for (const g of this.groups) this.finishGroup(g);
      return;
    }
    for (const g of this.groups) g.el.removeAttribute("data-built");
    const n = this.vw < 768 ? 4 : 6;
    this.agents = Array.from({ length: n }, (_, i) => ({
      x: -40, y: 0, color: COLORS[i % COLORS.length], tool: "arrow", busy: false, work: 0, freeAt: 0, path: null,
    }));
    // Reloaded partway down, or on a #link: the top isn't on screen, so there's nothing to open with.
    if (window.scrollY > this.vh / 2) {
      this.setPhase("following");
      for (const g of this.groups) if (g.opening) this.finishGroup(g);
      this.observe();
      return;
    }
    this.open();
  }

  private open() {
    this.setPhase("opening");
    this.startY = window.scrollY;
    this.t = 0;
    this.began = performance.now();
    this.agents.forEach((a, i) => {
      a.x = i % 2 ? this.vw + 24 : -24;
      a.y = this.vh * (0.2 + Math.random() * 0.5);
    });
    for (const g of this.groups) if (g.opening) this.beginGroup(g, DRAW_FROM);
    this.observe();
    // Any sign of wanting the page fast-forwards the opening.
    window.addEventListener("scroll", this.onScroll, { passive: true });
    for (const e of INTERRUPTS) window.addEventListener(e, this.hurryOpening, { passive: true, capture: true });
    this.wake();
  }
  private began = 0;

  private track = () => {
    const now = performance.now();
    const y = window.scrollY;
    const dt = now - this.lastScroll;
    // After a pause the first event has no speed to report; the next one does.
    this.velocity = dt > 0 && dt < 100 ? ((y - this.lastY) / dt) * 1000 : 0;
    if (y !== this.lastY) this.up = y < this.lastY;
    this.lastY = y;
    this.lastScroll = now;
  };
  private hurryOpening = () => {
    this.hurry = true;
  };
  /** Finish the opening now; sections further down still build as they're reached. */
  private skipOpening = () => {
    if (this.phase !== "opening") return;
    for (const g of this.groups) if (g.opening && g.state !== "built") this.finishGroup(g);
    this.endOpening();
  };
  private onScroll = () => {
    if (Math.abs(window.scrollY - this.startY) > 4) this.hurryOpening();
  };

  private endOpening() {
    this.unbindSkip();
    this.setPhase("following");
    // Only stepOpening lets go of the guide, and it won't run again.
    for (const a of this.agents) if (a.tool === "resize") this.release(a);
    for (const g of this.queue) g.since = performance.now();
    this.checkDone();
  }
  private unbindSkip() {
    window.removeEventListener("scroll", this.onScroll);
    for (const e of INTERRUPTS) window.removeEventListener(e, this.hurryOpening, { capture: true });
  }

  destroy() {
    this.unbindSkip();
    cancelAnimationFrame(this.raf);
    this.io?.disconnect();
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("scroll", this.track);
    document.removeEventListener("focusin", this.onFocus);
    for (const g of this.groups) this.finishGroup(g);
  }

  // ---------------------------------------------------------------- the page

  private collect() {
    const els = [
      ...document.querySelectorAll<HTMLElement>("main [data-build]"),
      ...document.querySelectorAll<HTMLElement>(FOOTER),
    ].filter(shown);
    this.groups = els.map((el) => {
      const opening = el.dataset.build === "hero" || el.dataset.build === "hero-text";
      return { el, state: "hidden", opening, leaves: [], since: 0, begun: 0 };
    });
  }

  private leavesOf(g: Group): Leaf[] {
    const leaves: Leaf[] = [];
    const add = (el: HTMLElement, kind: Kind, after?: Leaf, from?: HTMLElement) => {
      const leaf: Leaf = { el, kind, group: g, readyAt: 0, after, from, started: false, done: false };
      leaves.push(leaf);
      return leaf;
    };
    if (g.el.dataset.build === "hero") return add(g.el, "name"), leaves;
    if (g.el.dataset.build === "hero-text") return add(g.el, "text"), leaves;

    const walk = (el: HTMLElement, after?: Leaf) => {
      if (el.getAttribute("aria-hidden") === "true" || !shown(el)) return;
      if (/^H[1-6]$/.test(el.tagName)) return void add(el, "text", after);
      if (el.tagName === "P") return void add(el, "soft", after);
      const prev = el.previousElementSibling;
      if (el.tagName === "LI" && !el.querySelector("a")) {
        // Duplicated from its neighbour, unless it wrapped onto a new row.
        const beside = prev instanceof HTMLElement && Math.abs(prev.getBoundingClientRect().top - el.getBoundingClientRect().top) < 2;
        return void add(el, "box", after, beside ? prev : undefined);
      }
      if (/^(A|BUTTON)$/.test(el.tagName)) return void add(el, "box", after);
      if (!el.children.length) return void (el.textContent?.trim() && add(el, "soft", after));
      for (const c of el.children) if (c instanceof HTMLElement) walk(c, after);
    };
    const card = g.el.dataset.build === "card" ? (g.el.firstElementChild as HTMLElement | null) : null;
    if (card) {
      const frame = add(card, "box");
      for (const c of card.children) if (c instanceof HTMLElement) walk(c, frame);
    } else {
      for (const c of g.el.children) if (c instanceof HTMLElement) walk(c);
    }
    return leaves;
  }

  private observe() {
    for (const g of this.groups) if (!g.opening && g.state === "hidden") this.io?.observe(g.el);
  }
  private onSeen = (entries: IntersectionObserverEntry[]) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      this.io?.unobserve(e.target);
      const g = this.groups.find((x) => x.el === e.target);
      if (!g || g.state !== "hidden") continue;
      if (this.phase === "quiet") this.fadeIn(g);
      else {
        g.since = performance.now();
        this.queue.push(g);
        this.queue.sort((a, b) => this.groups.indexOf(a) - this.groups.indexOf(b));
        this.wake();
      }
    }
  };
  /** Keyboard focus must never land on something invisible. */
  private onFocus = (e: FocusEvent) => {
    const g = this.groups.find((x) => x.state !== "built" && x.el.contains(e.target as Node));
    if (g) this.finishGroup(g);
  };

  /** A half-built piece only brings in what's missing: the rest is already being read. */
  private fadeIn(g: Group) {
    const rest = g.state === "building" ? g.leaves.filter((l) => !l.done && l.el.style.opacity === "0").map((l) => l.el) : [g.el];
    this.finishGroup(g);
    rest.forEach((el) => this.animate(comeIn(el)));
  }

  /** The page's own animations run on real time, so their speed follows the clock's. */
  private animate(...anims: Animation[]) {
    for (const a of anims) a.playbackRate = this.pace / SPEED;
    this.anims.push(...anims);
  }

  /** Counts the times something was given up on, for `npm run check:build`. */
  private popped() {
    this.canvas.dataset.popped = String(+(this.canvas.dataset.popped ?? 0) + 1);
  }

  private beginGroup(g: Group, at: number) {
    this.setGroup(g, "building");
    g.begun = this.t;
    // Rushed: one block for the whole piece (the card itself, not its grid cell).
    const whole = g.el.dataset.build === "card" ? (g.el.firstElementChild as HTMLElement) : g.el;
    g.leaves = this.pace > RUSH && !g.opening
      ? [{ el: whole, kind: "box", group: g, readyAt: 0, started: false, done: false }]
      : this.leavesOf(g);
    const gap = g.opening ? 0 : Math.min(55, 520 / Math.max(1, g.leaves.length));
    const order = g.opening ? this.groups.filter((x) => x.opening).indexOf(g) : 0;
    g.leaves.forEach((l, i) => {
      l.readyAt = at + (g.opening ? order * PART_GAP + (l.kind === "text" ? TAGLINE_WAIT : 0) : i * gap);
      l.el.style.opacity = "0";
      this.pending.push(l);
    });
    g.el.setAttribute("data-built", "");
    if (!g.leaves.length) this.finishGroup(g);
  }

  private clean(l: Leaf) {
    l.el.style.removeProperty("opacity");
    l.el.style.removeProperty("clip-path");
  }

  /** Everything in it visible, nothing left running on it. Safe to call in any state. */
  private finishGroup(g: Group) {
    if (g.state === "built") return;
    const mine = new Set(g.leaves);
    g.leaves.forEach((l) => this.clean(l));
    this.pending = this.pending.filter((l) => !mine.has(l));
    this.jobs = this.jobs.filter((j) => {
      if (!mine.has(j.leaf)) return true;
      this.release(j.agent);
      return false;
    });
    this.copies = this.copies.filter((c) => {
      if (c.group !== g) return true;
      c.ghost.remove();
      g.el.style.removeProperty("position");
      this.release(c.agent);
      return false;
    });
    this.queue = this.queue.filter((x) => x !== g);
    g.leaves = [];
    g.el.setAttribute("data-built", "");
    this.setGroup(g, "built");
    this.checkDone();
  }
  private finishLeaf(l: Leaf) {
    l.done = true;
    this.clean(l);
    if (l.group.leaves.every((x) => x.done)) this.finishGroup(l.group);
  }
  private checkDone() {
    if (this.phase === "following" && this.groups.every((g) => g.state === "built")) this.setPhase("done");
  }

  // ---------------------------------------------------------------- cards: built once, then duplicated

  /** The finished card this one can be dragged out of: beside it, else above it. `wait` while that card is still going. */
  private copySource(g: Group): Group | "wait" | null {
    if (g.el.dataset.build !== "card" || this.pace > RUSH) return null;
    const r = g.el.getBoundingClientRect();
    const sibs = this.groups.filter((x) => x !== g && x.el.dataset.build === "card" && x.el.parentElement === g.el.parentElement);
    const before = sibs.filter((x) => this.groups.indexOf(x) < this.groups.indexOf(g));
    const near = before.reverse().find((x) => {
      const o = x.el.getBoundingClientRect();
      return Math.abs(o.top - r.top) < 4 || (Math.abs(o.left - r.left) < 4 && o.bottom > 60);
    });
    if (!near) return null;
    if (near.state === "built") return near;
    return near.state === "building" || this.queue.includes(near) ? "wait" : null;
  }

  private beginCopy(g: Group, src: Group) {
    const card = g.el.firstElementChild as HTMLElement;
    const a = this.freeAgent(card.getBoundingClientRect());
    if (!a) return this.beginGroup(g, this.t);
    this.setGroup(g, "building");
    g.begun = this.t;
    const from = (src.el.firstElementChild as HTMLElement).getBoundingClientRect();
    const to = card.getBoundingClientRect();
    const ghost = src.el.firstElementChild!.cloneNode(true) as HTMLElement;
    ghost.setAttribute("aria-hidden", "true");
    ghost.setAttribute("inert", "");
    g.leaves = [{ el: card, kind: "name", group: g, readyAt: 0, started: true, done: false }];
    card.style.opacity = "0";
    g.el.style.position = "relative"; // before offsetLeft, which is measured from the nearest positioned ancestor
    // Sized to the target, so it lands exactly on it. Fixed-size and out of flow: nothing on the page moves.
    Object.assign(ghost.style, {
      position: "absolute", left: `${card.offsetLeft}px`, top: `${card.offsetTop}px`, width: `${to.width}px`,
      height: `${to.height}px`, minHeight: "0", margin: "0", zIndex: "1", pointerEvents: "none",
    });
    g.el.append(ghost);
    g.el.setAttribute("data-built", "");
    a.busy = true;
    a.path = null;
    this.copies.push({ group: g, ghost, agent: a, dx: from.left - to.left, dy: from.top - to.top, t0: this.t });
  }

  private stepCopy(c: Copy) {
    const card = c.group.leaves[0].el;
    const to = rectOf(card, "box");
    const t = this.t - c.t0;
    const p = inOut(prog(t, 120, COPY_MS));
    const fade = prog(t, 120 + COPY_MS + 60, COPY_FADE_MS);
    const x = to.x + c.dx * (1 - p);
    const y = to.y + c.dy * (1 - p);
    c.ghost.style.transform = `translate(${c.dx * (1 - p)}px, ${c.dy * (1 - p)}px)`;
    c.ghost.style.opacity = String(1 - fade);
    c.ghost.style.filter = fade > 0 ? `blur(${fade * 6}px)` : "";
    card.style.opacity = String(fade);
    const a = c.agent;
    this.useInk(a);
    const reach = out(prog(t, 0, 120));
    a.tool = "arrow";
    a.x = lerp(a.x, x + to.w * 0.62, reach);
    a.y = lerp(a.y, y + to.h * 0.4, reach);
    this.selection({ x, y, w: to.w, h: to.h }, 1 - fade, true);
    if (p > 0.05) this.distance({ x: to.x + c.dx, y: to.y + c.dy, w: to.w, h: to.h }, { x, y, w: to.w, h: to.h }, 1 - fade);
    if (fade >= 1) {
      this.finishGroup(c.group);
    }
  }

  // ---------------------------------------------------------------- cursors

  /** Nearby, but each piece already done counts like extra distance, so the work goes round instead of to one or two. */
  private freeAgent(r: { x: number; y: number }) {
    let best: Agent | null = null;
    let d = Infinity;
    for (const a of this.agents) {
      if (a.busy) continue;
      const q = Math.hypot(a.x - r.x, a.y - r.y) + a.work * 500;
      if (q < d) [best, d] = [a, q];
    }
    if (best) best.work++;
    return best;
  }
  private release(a: Agent) {
    a.busy = false;
    a.tool = "arrow";
    a.freeAt = this.t;
  }
  private go(a: Agent, x: number, y: number, dur: number, delay = 0) {
    a.path = { x0: a.x, y0: a.y, x1: x, y1: y, t0: this.t + delay, dur, bend: (Math.random() - 0.5) * 0.35 };
  }
  private offscreen(a: Agent) {
    return a.x < -20 || a.x > this.vw + 20;
  }
  /** Nobody hangs around: whoever has no piece coming goes straight off the nearest side. Returns true once all are gone. */
  private sendHome() {
    const spare = this.agents.filter((a) => !a.busy && !this.offscreen(a));
    let extra = spare.length - this.pending.length - this.queue.length;
    for (const a of spare.sort((x, y) => x.freeAt - y.freeAt)) {
      if (extra-- <= 0) break;
      if (a.path || this.t - a.freeAt < LINGER) continue;
      this.go(a, a.x < this.vw / 2 ? -40 : this.vw + 40, a.y + (Math.random() - 0.5) * 120, 340);
    }
    return this.agents.every((a) => this.offscreen(a));
  }
  private stepPath(a: Agent) {
    const m = a.path;
    if (!m || a.busy) return;
    const p = prog(this.t, m.t0, m.dur);
    [a.x, a.y] = curve(m.x0, m.y0, m.x1, m.y1, m.bend, inOut(p));
    if (p >= 1) a.path = null;
  }

  private dispatch() {
    const held: Leaf[] = [];
    for (const l of this.pending) {
      // A card's contents wait for the card, unless there's no time for that.
      const rushed = this.pace > RUSH && !l.group.opening;
      const waiting = !!l.after && !l.after.done && !rushed;
      if ((this.t < l.readyAt && !rushed) || waiting) {
        // Its wait starts when its card is ready, not before.
        if (waiting) l.readyAt = Math.max(l.readyAt, this.t + 1);
        held.push(l);
        continue;
      }
      const r = rectOf(l.el, l.kind);
      const a = this.freeAgent(r);
      if (!a) {
        if (rushed || this.t - l.readyAt > MAX_WAIT) {
          // No cursor free: it still comes in softly, never just appears.
          this.animate(comeIn(l.el));
          this.finishLeaf(l);
        }
        else held.push(l);
        continue;
      }
      a.busy = true;
      a.path = null;
      const dist = Math.hypot(a.x - r.x, a.y - r.y);
      const chars = l.el.textContent?.length ?? 0;
      const big = Math.sqrt(r.w * r.h);
      this.jobs.push({
        leaf: l, agent: a, x0: a.x, y0: a.y, bend: (Math.random() - 0.5) * 0.3, t0: this.t,
        travel: clamp(90 + dist * 0.28, 110, 440),
        draw: l.kind === "text" ? 110 : clamp(110 + big * 0.55, 140, 360),
        reveal: l.kind === "text" ? clamp(chars * 7, 160, 560) : l.kind === "name" ? 260 : 240,
      });
      l.started = true;
    }
    // finishLeaf can finish the whole group, which prunes `pending`; keep only what is still wanted.
    this.pending = held.filter((l) => l.group.state === "building");
  }

  private stepJob(j: Job) {
    const { leaf: l, agent: a } = j;
    this.useInk(a);
    const r = rectOf(l.el, l.kind);
    // The box stays full size while the piece inside it zooms the last 2%.
    const k = parseFloat(getComputedStyle(l.el).scale) || 1;
    if (k < 1) {
      const e = l.el.getBoundingClientRect();
      const [cx, cy] = [e.left + e.width / 2, e.top + e.height / 2];
      Object.assign(r, { x: cx + (r.x - cx) / k, y: cy + (r.y - cy) / k, w: r.w / k, h: r.h / k });
    }
    const t = this.t - j.t0;
    const go = prog(t, 0, j.travel);
    const draw = inOut(prog(t, j.travel, j.draw));
    const rev = prog(t, j.travel + j.draw + (l.kind === "text" ? 0 : 50), j.reveal);
    const end = j.travel + j.draw + 50 + j.reveal;
    const fade = prog(t, end + HOLD * 0.4, HOLD * 0.6);
    const src = l.from && l.from.isConnected ? rectOf(l.from, "box") : null;

    if (go < 1) {
      a.tool = go > 0.5 ? (l.kind === "text" ? "text" : src ? "arrow" : "cross") : "arrow";
      const [tx, ty] = src ? [src.x + src.w, src.y + src.h] : [r.x, r.y];
      [a.x, a.y] = curve(j.x0, j.y0, tx, ty, j.bend, inOut(go));
      return false;
    }
    if (l.kind === "text") {
      const box = { x: r.x - 3, y: r.y - 1, w: (r.w + 6) * draw, h: r.h + 2 };
      const caret = this.type(l.el, r, rev);
      if (rev < 1) {
        this.outline(box, 0.75);
        if (caret) this.line(caret.x, caret.y, caret.x, caret.y + caret.h, this.dark ? "#fff" : "#111", 0.9);
        a.tool = "text";
        const follow = out(prog(t, j.travel, j.draw + 120));
        a.x = lerp(r.x, Math.min(r.x + r.w * 0.75, this.vw - 20), follow);
        a.y = lerp(r.y, r.y + r.h + 12, follow);
      } else {
        a.tool = "arrow";
        this.selection({ ...box, w: r.w + 6 }, 1 - fade, false);
      }
    } else {
      const b = src && draw < 1
        ? { x: lerp(src.x, r.x, draw), y: lerp(src.y, r.y, draw), w: lerp(src.w, r.w, draw), h: lerp(src.h, r.h, draw) }
        : { x: r.x, y: r.y, w: r.w * draw, h: r.h * draw };
      a.tool = src || draw >= 1 ? "arrow" : "cross";
      [a.x, a.y] = [b.x + b.w, b.y + b.h];
      if (l.kind === "name") {
        if (rev > 0 && l.el.style.opacity) this.animate(...lettersIn(l.el));
        if (rev < 1) this.fill({ x: b.x + b.w * rev, y: b.y, w: b.w * (1 - rev), h: b.h });
      } else {
        if (rev > 0 && l.el.style.opacity) this.animate(comeIn(l.el));
        if (l.kind === "box") this.fill(b, 1 - rev);
      }
      this.selection(b, 1 - fade, true);
      if (src && draw < 1) this.distance(src, b, 1);
    }
    return fade >= 1;
  }

  /** Types the element's text by uncovering whole lines, then part of the current one. Returns the caret. */
  private type(el: HTMLElement, ink: Rect, p: number): Rect | null {
    if (p >= 1) {
      this.clean({ el } as Leaf);
      return null;
    }
    const e = el.getBoundingClientRect();
    const lh = parseFloat(getComputedStyle(el).lineHeight) || ink.h;
    const lines = Math.max(1, Math.round(ink.h / lh));
    const h = ink.h / lines;
    const at = p * lines;
    const row = Math.min(lines - 1, Math.floor(at));
    const x = ink.x - e.left + ink.w * (at - row);
    const y0 = row ? ink.y - e.top + row * h : -20;
    const y1 = row === lines - 1 ? e.height + 20 : ink.y - e.top + (row + 1) * h;
    el.style.opacity = p > 0 ? "1" : "0";
    el.style.clipPath = `polygon(-9px -20px, ${e.width + 9}px -20px, ${e.width + 9}px ${y0}px, ${x}px ${y0}px, ${x}px ${y1}px, -9px ${y1}px)`;
    return { x: e.left + x + 1, y: ink.y + row * h + h * 0.12, w: 1, h: h * 0.76 };
  }

  // ---------------------------------------------------------------- the loop

  private wake() {
    if (this.raf) return;
    this.last = 0;
    this.pace = SPEED;
    this.raf = requestAnimationFrame(this.frame);
  }
  private sleep() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ctx.clearRect(0, 0, this.vw, this.vh);
  }
  private resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.vw = document.documentElement.clientWidth;
    this.vh = window.innerHeight;
    this.canvas.width = this.vw * dpr;
    this.canvas.height = this.vh * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  /** As fast as the most pressing piece needs to be done by the reading line: up at once, back down gently. */
  private setPace(dt: number) {
    if (performance.now() - this.lastScroll > 100) this.velocity = 0;

    let need = this.hurry && this.phase === "opening" ? MAX_PACE : SPEED;
    // Sections aren't built during the opening, so they can't hurry it.
    for (const g of this.phase === "opening" ? [] : this.groups) {
      if (g.opening || (g.state !== "building" && !this.queue.includes(g))) continue;
      const r = g.el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > this.vh) continue;
      const room = this.up ? this.vh * (1 - LINE) - r.bottom : r.top - this.vh * LINE;
      const speed = Math.abs(this.velocity);
      // Standing still below the line there's all the time in the world.
      const left = room <= 0 ? SNAP : speed < 50 ? Infinity : Math.max(SNAP / 2, (room / speed) * 1000);
      const work = g.state === "building" ? Math.max(WORK / 4, WORK - (this.t - g.begun)) : WORK;
      need = Math.max(need, work / left);
    }
    need = Math.min(MAX_PACE, need);
    this.pace = need >= this.pace ? need : this.pace + (need - this.pace) * Math.min(1, dt / 250);
    this.anims = this.anims.filter((a) => a.playState !== "finished");
    for (const a of this.anims) a.playbackRate = this.pace / SPEED;
  }

  private frame = (now: number) => {
    const real = this.last ? now - this.last : 0;
    this.setPace(real);
    // A long frame (or a hidden tab) pauses the show instead of skipping through it.
    const dt = Math.min(real, 50);
    this.last = now;
    this.t += dt * this.pace;
    this.raf = requestAnimationFrame(this.frame);
    this.dark = document.documentElement.classList.contains("dark");
    this.ctx.clearRect(0, 0, this.vw, this.vh);

    if (this.phase === "opening" && now - this.began > OPENING_LIMIT) this.skipOpening();
    if (this.phase === "opening") this.stepOpening();
    else {
      // The way you're heading decides what's nearest the line, so what gets built first.
      this.queue.sort((a, b) => (this.groups.indexOf(a) - this.groups.indexOf(b)) * (this.up ? -1 : 1));
      for (const g of [...this.queue]) {
        const src = this.copySource(g);
        if (src === "wait") continue;
        this.queue = this.queue.filter((x) => x !== g);
        if (src) this.beginCopy(g, src);
        else this.beginGroup(g, this.t);
      }
      // Out of time, or scrolled past: just be there.
      for (const g of this.groups) {
        if (g.state !== "building" && !this.queue.includes(g)) continue;
        if (now - g.since > PIECE_LIMIT) {
          this.popped();
          this.fadeIn(g);
          continue;
        }
        const r = g.el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > this.vh + 40) this.finishGroup(g);
      }
    }
    this.dispatch();
    for (const j of [...this.jobs]) {
      if (!this.jobs.includes(j) || !this.stepJob(j)) continue;
      this.jobs = this.jobs.filter((x) => x !== j);
      this.release(j.agent);
      this.finishLeaf(j.leaf);
    }
    for (const c of [...this.copies]) this.stepCopy(c);
    for (const a of this.agents) {
      this.stepPath(a);
      this.cursor(a);
    }

    const active = this.jobs.length || this.pending.length || this.copies.length || this.queue.length;
    if (this.phase === "opening") {
      if (this.t > DRAW_FROM) this.sendHome();
    } else if (this.sendHome() && !active) this.sleep();
  };

  /** One cursor slides the red guide onto the page's left edge; the others are already drawing the name against it. */
  private stepOpening() {
    const { t, vw, vh } = this;
    const hero = this.groups.find((g) => g.el.dataset.build === "hero");
    if (hero && vw >= 768 && t > GUIDE_FROM) {
      const p = out(prog(t, GUIDE_FROM, GUIDE_MS));
      const x = Math.round(hero.el.getBoundingClientRect().left * p) + 0.5;
      this.line(x, 0, x, vh, RED, 0.6);
      const b = this.agents[0];
      if (p < 1) {
        b.busy = true;
        b.tool = "resize";
        [b.x, b.y] = [x, vh * 0.5];
      } else if (b.tool === "resize") this.release(b);
    }
    if (this.groups.every((g) => !g.opening || g.state === "built")) this.endOpening();
  }

  // ---------------------------------------------------------------- drawing

  /** Everything a cursor draws is in its own colour. Red stays for the guide and distances. */
  private ink = "";
  private useInk(a: Agent) {
    this.ink = (this.dark ? COLORS : INKS)[this.agents.indexOf(a) % COLORS.length];
  }
  private line(x0: number, y0: number, x1: number, y1: number, color: string, alpha: number) {
    const c = this.ctx;
    c.globalAlpha = alpha;
    c.strokeStyle = color;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
    c.globalAlpha = 1;
  }
  private outline(r: Rect, alpha: number) {
    const c = this.ctx;
    c.globalAlpha = alpha;
    c.strokeStyle = this.ink;
    c.lineWidth = 1;
    c.strokeRect(r.x, r.y, r.w, r.h);
    c.globalAlpha = 1;
  }
  private fill(r: Rect, alpha = 1) {
    this.ctx.globalAlpha = alpha * 0.3;
    this.ctx.fillStyle = this.ink;
    this.ctx.fillRect(r.x, r.y, r.w, r.h);
    this.ctx.globalAlpha = 1;
  }
  private dot(x: number, y: number, alpha: number) {
    const c = this.ctx;
    c.globalAlpha = alpha;
    c.fillStyle = "#fff";
    c.strokeStyle = this.ink;
    c.lineWidth = this.dark ? 0.5 : 1.25;
    c.beginPath();
    c.arc(x, y, 3, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.globalAlpha = 1;
  }
  private tag(text: string, cx: number, y: number, color: string, alpha: number) {
    const c = this.ctx;
    c.globalAlpha = alpha;
    c.font = FONT;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const w = c.measureText(text).width + 10;
    c.fillStyle = color === RED ? "#d92d2d" : color;
    c.fillRect(cx - w / 2, y, w, 16);
    c.fillStyle = color === RED || !this.dark ? "#fff" : "#111";
    c.fillText(text, cx, y + 8.5);
    c.globalAlpha = 1;
  }
  /** Box in the cursor's colour, four white handles, "W × H" underneath. */
  private selection(r: Rect, alpha: number, label: boolean) {
    if (alpha <= 0) return;
    this.outline(r, alpha);
    this.dot(r.x, r.y, alpha);
    this.dot(r.x + r.w, r.y, alpha);
    this.dot(r.x, r.y + r.h, alpha);
    this.dot(r.x + r.w, r.y + r.h, alpha);
    // Small pieces (tags, icons) go without: a label each was clutter.
    if (label ? r.w > 110 || r.h > 60 : r.w > 60) this.tag(`${Math.round(r.w)} × ${Math.round(r.h)}`, r.x + r.w / 2, r.y + r.h + 5, this.ink, alpha);
  }
  /** Red spacing measurement between a piece and the copy being dragged out of it. */
  private distance(a: Rect, b: Rect, alpha: number) {
    const across = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
    const gap = Math.round(across ? Math.abs(b.x - a.x) - a.w : Math.abs(b.y - a.y) - a.h);
    if (gap < 2) return;
    if (across) {
      const x0 = b.x > a.x ? a.x + a.w : a.x;
      const y = a.y + a.h / 2;
      this.line(x0, y, b.x > a.x ? b.x : b.x + b.w, y, RED, alpha);
      this.tag(`${gap}`, x0 + ((b.x > a.x ? 1 : -1) * gap) / 2, y - 8, RED, alpha);
    } else {
      const x = a.x + a.w / 2;
      const y0 = b.y > a.y ? a.y + a.h : a.y;
      this.line(x, y0, x, b.y > a.y ? b.y : b.y + b.h, RED, alpha);
      this.tag(`${gap}`, x, y0 + ((b.y > a.y ? 1 : -1) * gap) / 2 - 8, RED, alpha);
    }
  }
  private cursor(a: Agent) {
    const c = this.ctx;
    if (a.x < -30 || a.x > this.vw + 30) return;
    c.save();
    c.translate(a.x, a.y);
    c.lineJoin = c.lineCap = "round";
    const edge = this.dark ? "#fff" : "#1c1c1a";
    if (a.tool === "arrow") {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(5, 15.5);
      c.lineTo(8.2, 8.6);
      c.lineTo(15.5, 5.6);
      c.closePath();
      c.strokeStyle = edge;
      c.lineWidth = 2.6;
      c.stroke();
      c.fillStyle = a.color;
      c.fill();
    } else {
      c.beginPath();
      if (a.tool === "cross") {
        c.moveTo(-8, 0); c.lineTo(8, 0); c.moveTo(0, -8); c.lineTo(0, 8);
      } else if (a.tool === "text") {
        c.moveTo(-4, -9); c.lineTo(4, -9); c.moveTo(0, -9); c.lineTo(0, 9); c.moveTo(-4, 9); c.lineTo(4, 9);
      } else {
        c.moveTo(-9, 0); c.lineTo(9, 0); c.moveTo(-6, -3); c.lineTo(-9, 0); c.lineTo(-6, 3); c.moveTo(6, -3); c.lineTo(9, 0); c.lineTo(6, 3);
      }
      c.strokeStyle = edge;
      c.lineWidth = 4;
      c.stroke();
      c.strokeStyle = a.color;
      c.lineWidth = 2;
      c.stroke();
    }
    c.restore();
  }
}

const INTERRUPTS = ["wheel", "touchmove", "pointerdown", "keydown"] as const;

function curve(x0: number, y0: number, x1: number, y1: number, bend: number, p: number): [number, number] {
  const mx = (x0 + x1) / 2 - (y1 - y0) * bend;
  const my = (y0 + y1) / 2 + (x1 - x0) * bend;
  const q = 1 - p;
  return [q * q * x0 + 2 * q * p * mx + p * p * x1, q * q * y0 + 2 * q * p * my + p * p * y1];
}
