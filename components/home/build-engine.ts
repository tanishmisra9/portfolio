import { BUILD_GROUP, BUILD_PHASE, move, type BuildGroupState, type BuildPhase } from "@/lib/state-machines";

/**
 * The "agents build the page" effect. One fixed canvas draws everything that isn't the page (cursors, selection boxes,
 * size labels, guides, rulers); the page itself is ordinary HTML whose pieces ("leaves") are uncovered with inline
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
  angle: number;
  busy: boolean;
  /** Where it's heading when it has no job. */
  path: { x0: number; y0: number; x1: number; y1: number; t0: number; dur: number; bend: number } | null;
};
/** text: typed. box: grey block, then the real thing. wipe: grey block, uncovered top to bottom. line: a border. */
type Kind = "text" | "box" | "wipe" | "line";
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
type Group = { el: HTMLElement; state: BuildGroupState; opening: boolean; leaves: Leaf[]; count: number; /** Real time it came on screen. */ since: number };

const COLORS = ["#ff7a8a", "#45d6a4", "#ffc24d", "#b18cff", "#58c4f6", "#ff9f5a", "#f58be0", "#5fe0d0"];
const BLUE = "#3a9bea";
const RED = "#ff4a4a";
const BLOCK = "rgb(122 128 140 / 0.36)";
const FONT = '500 11px system-ui, -apple-system, sans-serif';
const RULER = 18;
const HOLD = 170; // the finished selection stays this long
const COPY_MS = 420;
const COPY_FADE_MS = 260;
/** A piece nobody has picked up after this long just appears: reading never waits for the show. */
const MAX_WAIT = 900;
/** Real-time limits. The show's own clock slows down with the frame rate, and a struggling device must not hide the page. */
const PIECE_LIMIT = 3000;
const OPENING_LIMIT = 6000;
/** Opening beats, in ms. */
const SWARM_IN = 420;
const BURST = 760;
const FRAME_FROM = 900;
const GUIDE_FROM = 1120;
const DRAW_FROM = 1380;

const CHROME = "[data-site-header], [data-site-header] a, [data-site-header] button";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const prog = (t: number, from: number, dur: number) => clamp((t - from) / dur, 0, 1);
const inOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const out = (p: number) => 1 - Math.pow(1 - p, 3);
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/** Ink box: a paragraph's element is as wide as its column, its text usually isn't. */
function rectOf(el: HTMLElement, kind: Kind): Rect {
  let r = el.getBoundingClientRect();
  if (kind === "text") {
    const range = document.createRange();
    range.selectNodeContents(el);
    const ink = range.getBoundingClientRect();
    if (ink.width) r = ink;
  }
  if (kind === "line") return { x: r.left, y: r.bottom, w: r.width, h: 0 };
  return { x: r.left, y: r.top, w: r.width, h: r.height };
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
  private openedAt = 0;
  private lastWork = 0;
  private startY = 0;
  private built = 0;
  private dark = true;
  private vw = 0;
  private vh = 0;
  speed = 1;

  constructor(
    private canvas: HTMLCanvasElement,
    private on: {
      phase: (p: BuildPhase) => void;
      progress: (built: number, total: number) => void;
      working: (w: boolean) => void;
    },
  ) {
    this.ctx = canvas.getContext("2d")!;
  }

  get agentCount() {
    return this.agents.length;
  }

  private setPhase(to: BuildPhase) {
    this.phase = move(BUILD_PHASE, this.phase, to);
    this.on.phase(this.phase);
  }
  private setGroup(g: Group, to: BuildGroupState) {
    g.state = move(BUILD_GROUP, g.state, to);
  }

  /** `play: false` (coming back to the page): no cursors, pieces just fade in as they're reached. */
  start(play: boolean) {
    this.resize();
    this.collect();
    window.addEventListener("resize", this.resize);
    document.addEventListener("focusin", this.onFocus);
    this.io = new IntersectionObserver(this.onSeen, { rootMargin: "-60px 0px" });
    if (!play) {
      this.setPhase("quiet");
      // The first screen isn't observed (the opening normally reveals it), so it's shown here.
      for (const g of this.groups) {
        if (g.el.matches(CHROME)) this.finishGroup(g);
        else if (g.opening) this.fadeIn(g);
      }
      this.observe();
      return;
    }
    for (const g of this.groups) g.el.removeAttribute("data-built");
    const n = this.vw < 768 ? 6 : 15;
    this.agents = Array.from({ length: n }, (_, i) => ({
      x: -40, y: 0, color: COLORS[i % COLORS.length], tool: "arrow", angle: 0, busy: false, path: null,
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

  replay() {
    window.scrollTo(0, 0);
    for (const g of this.groups) {
      this.setGroup(g, "hidden");
      g.el.removeAttribute("data-built");
    }
    this.leaving = false;
    this.built = 0;
    this.io?.disconnect();
    this.open();
  }

  private open() {
    this.setPhase("opening");
    this.startY = window.scrollY;
    this.t = 0;
    this.openedAt = 0;
    this.began = performance.now();
    this.agents.forEach((a, i) => {
      const left = i % 2 === 0;
      a.busy = false;
      a.path = null;
      a.tool = "arrow";
      a.x = this.vw * (left ? 0.04 + Math.random() * 0.18 : 0.78 + Math.random() * 0.18);
      a.y = this.vh * (0.22 + Math.random() * 0.5);
    });
    const homes = this.agents.map((a) => ({ x: a.x, y: a.y }));
    this.swarm = homes;
    for (const g of this.groups) if (g.opening) this.beginGroup(g, DRAW_FROM);
    this.observe();
    // Any sign of wanting the page ends the opening at once.
    window.addEventListener("scroll", this.onScroll, { passive: true });
    for (const e of INTERRUPTS) window.addEventListener(e, this.skipOpening, { passive: true, capture: true });
    this.wake();
  }
  private began = 0;
  private swarm: { x: number; y: number }[] = [];

  /** Finish the opening now; sections further down still build as they're reached. */
  private skipOpening = (e?: Event) => {
    // The bar's own buttons (speed, close) aren't an interruption.
    if (this.phase !== "opening" || (e?.target instanceof Element && e.target.closest("[data-build-bar]"))) return;
    for (const g of this.groups) if (g.opening && g.state !== "built") this.finishGroup(g);
    this.endOpening();
  };
  private onScroll = () => {
    if (Math.abs(window.scrollY - this.startY) > 4) this.skipOpening();
  };

  private endOpening() {
    this.unbindSkip();
    this.setPhase("following");
    for (const g of this.queue) g.since = performance.now();
    for (const a of this.agents) if (!a.busy) this.wander(a);
    this.checkDone();
  }
  private unbindSkip() {
    window.removeEventListener("scroll", this.onScroll);
    for (const e of INTERRUPTS) window.removeEventListener(e, this.skipOpening, { capture: true });
  }

  /** The bar's close button: no more cursors on this visit. */
  quit() {
    this.unbindSkip();
    for (const g of this.groups) if (g.state === "building" || g.opening) this.finishGroup(g);
    if (this.phase !== "quiet" && this.phase !== "done") this.setPhase("quiet");
    for (const g of this.queue.splice(0)) this.fadeIn(g);
    this.sleep();
  }

  destroy() {
    this.unbindSkip();
    cancelAnimationFrame(this.raf);
    this.io?.disconnect();
    window.removeEventListener("resize", this.resize);
    document.removeEventListener("focusin", this.onFocus);
    for (const g of this.groups) this.finishGroup(g);
  }

  // ---------------------------------------------------------------- the page

  private collect() {
    const els = [
      ...document.querySelectorAll<HTMLElement>(CHROME),
      ...document.querySelectorAll<HTMLElement>("main [data-build]"),
      ...document.querySelectorAll<HTMLElement>("[data-site-footer]"),
    ].filter(shown);
    this.groups = els.map((el) => {
      const opening = el.matches(CHROME) || el.dataset.build === "hero" || el.dataset.build === "hero-text";
      const g: Group = { el, state: "hidden", opening, leaves: [], count: 0, since: 0 };
      g.count = this.leavesOf(g).length;
      return g;
    });
  }

  private leavesOf(g: Group): Leaf[] {
    const leaves: Leaf[] = [];
    const add = (el: HTMLElement, kind: Kind, after?: Leaf, from?: HTMLElement) => {
      const leaf: Leaf = { el, kind, group: g, readyAt: 0, after, from, started: false, done: false };
      leaves.push(leaf);
      return leaf;
    };
    if (g.el.matches("[data-site-header]")) return add(g.el, "line"), leaves;
    if (g.el.matches(CHROME)) return add(g.el, "box"), leaves;
    if (g.el.dataset.build === "hero") return add(g.el, "wipe"), leaves;
    if (g.el.dataset.build === "hero-text") return add(g.el, "text"), leaves;

    const walk = (el: HTMLElement, after?: Leaf) => {
      if (el.getAttribute("aria-hidden") === "true" || !shown(el)) return;
      if (/^(H[1-6]|P)$/.test(el.tagName)) return void add(el, "text", after);
      const prev = el.previousElementSibling;
      if (el.tagName === "LI" && !el.querySelector("a")) {
        // Duplicated from its neighbour, unless it wrapped onto a new row.
        const beside = prev instanceof HTMLElement && Math.abs(prev.getBoundingClientRect().top - el.getBoundingClientRect().top) < 2;
        return void add(el, "box", after, beside ? prev : undefined);
      }
      if (/^(A|BUTTON)$/.test(el.tagName)) return void add(el, "box", after);
      if (!el.children.length) return void (el.textContent?.trim() && add(el, "text", after));
      for (const c of el.children) if (c instanceof HTMLElement) walk(c, after);
    };
    const card = g.el.dataset.build === "card" ? (g.el.firstElementChild as HTMLElement | null) : null;
    if (card) {
      const frame = add(card, "wipe");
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

  private fadeIn(g: Group) {
    this.finishGroup(g);
    g.el.animate(
      [
        { opacity: 0, filter: "blur(8px)", scale: 0.98 },
        { opacity: 1, filter: "blur(0px)", scale: 1 },
      ],
      { duration: 600, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    );
  }

  private beginGroup(g: Group, at: number) {
    this.setGroup(g, "building");
    g.leaves = this.leavesOf(g);
    const gap = g.opening ? 0 : Math.min(55, 520 / Math.max(1, g.leaves.length));
    const order = g.opening ? this.groups.filter((x) => x.opening).indexOf(g) : 0;
    g.leaves.forEach((l, i) => {
      l.readyAt = at + (g.opening ? order * 85 : i * gap);
      if (l.kind !== "line") l.el.style.opacity = "0";
      this.pending.push(l);
    });
    if (g.leaves[0]?.kind !== "line") g.el.setAttribute("data-built", "");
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
    this.built += g.count - g.leaves.filter((l) => l.done).length;
    g.leaves = [];
    g.el.setAttribute("data-built", "");
    this.setGroup(g, "built");
    this.report();
    this.checkDone();
  }
  private finishLeaf(l: Leaf) {
    l.done = true;
    this.clean(l);
    this.built++;
    this.report();
    if (l.group.leaves.every((x) => x.done)) this.finishGroup(l.group);
  }
  private report() {
    this.on.progress(this.built, this.groups.reduce((s, g) => s + g.count, 0));
  }
  private checkDone() {
    if (this.phase === "following" && this.groups.every((g) => g.state === "built")) this.setPhase("done");
  }

  // ---------------------------------------------------------------- cards: built once, then duplicated

  /** The finished card this one can be dragged out of: beside it, else above it. `wait` while that card is still going. */
  private copySource(g: Group): Group | "wait" | null {
    if (g.el.dataset.build !== "card") return null;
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
    const from = (src.el.firstElementChild as HTMLElement).getBoundingClientRect();
    const to = card.getBoundingClientRect();
    const ghost = src.el.firstElementChild!.cloneNode(true) as HTMLElement;
    ghost.setAttribute("aria-hidden", "true");
    ghost.setAttribute("inert", "");
    g.leaves = [{ el: card, kind: "wipe", group: g, readyAt: 0, started: true, done: false }];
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

  private freeAgent(r: { x: number; y: number }) {
    let best: Agent | null = null;
    let d = Infinity;
    for (const a of this.agents) {
      if (a.busy) continue;
      const q = Math.hypot(a.x - r.x, a.y - r.y);
      if (q < d) [best, d] = [a, q];
    }
    return best;
  }
  private release(a: Agent) {
    a.busy = false;
    a.tool = "arrow";
    this.wander(a);
  }
  private go(a: Agent, x: number, y: number, dur: number, delay = 0) {
    a.path = { x0: a.x, y0: a.y, x1: x, y1: y, t0: this.t + delay, dur, bend: (Math.random() - 0.5) * 0.35 };
  }
  /** Step aside to somewhere nearby, the way a person parks the mouse. */
  private wander(a: Agent) {
    const ang = Math.random() * Math.PI * 2;
    const d = 70 + Math.random() * 190;
    this.go(a, clamp(a.x + Math.cos(ang) * d, 24, this.vw - 30), clamp(a.y + Math.sin(ang) * d, 110, this.vh - 90), 380 + Math.random() * 320);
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
      if (this.t < l.readyAt || (l.after && !l.after.done)) {
        // Its wait starts when its card is ready, not before.
        if (l.after && !l.after.done) l.readyAt = Math.max(l.readyAt, this.t + 1);
        held.push(l);
        continue;
      }
      const r = rectOf(l.el, l.kind);
      const a = this.freeAgent(r);
      if (!a) {
        if (this.t - l.readyAt > MAX_WAIT) this.finishLeaf(l);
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
        travel: clamp(90 + dist * 0.28, 110, 340),
        draw: l.kind === "text" ? 110 : clamp(110 + big * 0.55, 140, 360),
        reveal: l.kind === "text" ? clamp(chars * 7, 160, 560) : l.kind === "wipe" ? 260 : 110,
      });
      l.started = true;
    }
    // finishLeaf can finish the whole group, which prunes `pending`; keep only what is still wanted.
    this.pending = held.filter((l) => l.group.state === "building");
  }

  private stepJob(j: Job) {
    const { leaf: l, agent: a } = j;
    const r = rectOf(l.el, l.kind);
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
    if (l.kind === "line") {
      [a.x, a.y] = [r.x + r.w * draw, r.y];
      this.line(r.x, r.y, a.x, r.y, BLUE, 1 - fade);
      this.dot(r.x, r.y, 1 - fade);
      this.dot(a.x, r.y, 1 - fade);
      this.tag(`${Math.round(r.w * draw)}`, r.x + (r.w * draw) / 2, r.y + 5, BLUE, 1 - fade);
      if (draw >= 1) l.el.setAttribute("data-built", "");
    } else if (l.kind === "text") {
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
      if (l.kind === "wipe") {
        l.el.style.opacity = rev > 0 ? "1" : "0";
        l.el.style.clipPath = `inset(-12% -4% ${(1 - out(rev)) * 112 - 12}% -4%)`;
        const y = b.y + b.h * out(rev);
        if (rev < 1) this.fill({ x: b.x, y, w: b.w, h: b.y + b.h - y });
      } else {
        l.el.style.opacity = String(rev);
        this.fill(b, 1 - rev);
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
    this.lastWork = this.t;
    this.on.working(true);
    this.raf = requestAnimationFrame(this.frame);
  }
  private sleep() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ctx.clearRect(0, 0, this.vw, this.vh);
    this.on.working(false);
  }
  private resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.vw = document.documentElement.clientWidth;
    this.vh = window.innerHeight;
    this.canvas.width = this.vw * dpr;
    this.canvas.height = this.vh * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  private frame = (now: number) => {
    // A long frame (or a hidden tab) pauses the show instead of skipping through it.
    const dt = this.last ? Math.min(now - this.last, 50) : 0;
    this.last = now;
    this.t += dt * this.speed;
    this.raf = requestAnimationFrame(this.frame);
    this.dark = document.documentElement.classList.contains("dark");
    this.ctx.clearRect(0, 0, this.vw, this.vh);

    if (this.phase === "opening" && now - this.began > OPENING_LIMIT) this.skipOpening();
    if (this.phase === "opening") this.stepOpening();
    else {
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
      if (this.phase !== "opening" || this.t >= BURST) a.angle *= 0.78; // straighten up after the swarm
      this.stepPath(a);
      this.cursor(a);
    }

    const active = this.phase === "opening" || this.jobs.length || this.pending.length || this.copies.length || this.queue.length;
    if (active) {
      this.lastWork = this.t;
      this.leaving = false;
    } else if (this.t - this.lastWork > 600 && !this.leaving) {
      // Nothing left to do here: everyone leaves to the right, like the end of the source video.
      this.leaving = true;
      for (const a of this.agents) this.go(a, this.vw + 60, clamp(a.y + (Math.random() - 0.5) * 160, 0, this.vh), 620, Math.random() * 320);
    } else if (this.leaving && this.agents.every((a) => !a.path)) this.sleep();
  };
  private leaving = false;

  /** Swarm a blank mark, burst apart, then rulers, the page frame and the left guide. */
  private stepOpening() {
    const { t, vw, vh } = this;
    const cx = vw / 2;
    const cy = vh * 0.46;
    if (t < BURST) {
      const gather = inOut(prog(t, 0, SWARM_IN));
      this.agents.forEach((a, i) => {
        const s = this.swarm[i];
        const ang = (i / this.agents.length) * Math.PI * 2 + t * 0.0042;
        const rad = 62 + (i % 4) * 17;
        const x = lerp(s.x, cx + Math.cos(ang) * rad, gather);
        const y = lerp(s.y, cy + Math.sin(ang) * rad * 0.8, gather);
        if (Math.hypot(x - a.x, y - a.y) > 0.5) a.angle = Math.atan2(y - a.y, x - a.x) + Math.PI * 0.75;
        a.x = x;
        a.y = y;
        a.path = null;
      });
      const alpha = 1 - prog(t, BURST - 120, 120);
      const c = this.ctx;
      c.globalAlpha = alpha * 0.7;
      c.strokeStyle = c.fillStyle = this.dark ? "#8a8a8a" : "#777";
      c.lineWidth = 2;
      c.strokeRect(cx - 19, cy - 19, 38, 38);
      c.font = "700 15px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("TM", cx, cy + 1);
      c.globalAlpha = 1;
      return;
    }
    if (this.openedAt === 0) {
      this.openedAt = t;
      this.agents.forEach((a, i) => {
        // Spread on a loose grid, so they cover the screen instead of clumping.
        const cols = vw < 768 ? 2 : 5;
        const rows = Math.ceil(this.agents.length / cols);
        const x = ((i % cols) + 0.2 + Math.random() * 0.6) / cols;
        const y = (Math.floor(i / cols) + 0.15 + Math.random() * 0.7) / rows;
        this.go(a, 30 + x * (vw - 60), 100 + y * (vh - 200), 380 + Math.random() * 160);
      });
    }
    const last = this.groups.filter((g) => g.opening).every((g) => g.state === "built");
    const wide = vw >= 768;
    // The page frame, dragged corner to corner by one crosshair; the rulers light up with it.
    const p = inOut(prog(t, FRAME_FROM, 460));
    const gone = prog(t, FRAME_FROM + 620, 240);
    if (wide) this.rulers(prog(t, BURST, 160), p * (1 - gone));
    const lead = this.agents[0];
    if (t > FRAME_FROM - 60 && gone < 1) {
      if (p < 1) {
        lead.path = null;
        lead.tool = "cross";
        [lead.x, lead.y] = [vw * p, vh * p];
      } else if (lead.tool === "cross" && !lead.busy) this.release(lead);
      const c = this.ctx;
      c.globalAlpha = 0.09 * (1 - gone);
      c.fillStyle = BLUE;
      c.fillRect(0, 0, vw * p, vh * p);
      c.globalAlpha = 1;
      this.outline({ x: 0.5, y: 0.5, w: vw * p - 1, h: vh * p - 1 }, 0.8 * (1 - gone));
      this.tag(`${Math.round(vw * p)} × ${Math.round(vh * p)}`, (vw * p) / 2, Math.min(vh * p + 5, vh - 92), BLUE, 1 - gone);
    }
    // The red guide, pulled out of the left ruler onto the page's left edge. Bright while things snap to it.
    const hero = this.groups.find((g) => g.el.dataset.build === "hero");
    if (hero && wide && t > GUIDE_FROM) {
      const g = inOut(prog(t, GUIDE_FROM, 300));
      const x = Math.round(lerp(RULER, hero.el.getBoundingClientRect().left, g)) + 0.5;
      this.line(x, 0, x, vh, RED, g < 1 ? 0.45 : 0.8);
      const b = this.agents[1];
      if (b && g < 1) {
        b.path = null;
        b.tool = "resize";
        [b.x, b.y] = [x, vh * 0.42];
      } else if (b?.tool === "resize") this.release(b);
    }
    if (last) this.endOpening();
  }

  // ---------------------------------------------------------------- drawing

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
    c.strokeStyle = BLUE;
    c.lineWidth = 1;
    c.strokeRect(r.x, r.y, r.w, r.h);
    c.globalAlpha = 1;
  }
  private fill(r: Rect, alpha = 1) {
    this.ctx.globalAlpha = alpha;
    this.ctx.fillStyle = BLOCK;
    this.ctx.fillRect(r.x, r.y, r.w, r.h);
    this.ctx.globalAlpha = 1;
  }
  private dot(x: number, y: number, alpha: number) {
    const c = this.ctx;
    c.globalAlpha = alpha;
    c.fillStyle = "#fff";
    c.strokeStyle = BLUE;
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
    c.fillStyle = color === BLUE ? "#1f7fd0" : "#d92d2d";
    c.fillRect(cx - w / 2, y, w, 16);
    c.fillStyle = "#fff";
    c.fillText(text, cx, y + 8.5);
    c.globalAlpha = 1;
  }
  /** Blue box, four white handles, "W × H" underneath. */
  private selection(r: Rect, alpha: number, label: boolean) {
    if (alpha <= 0) return;
    this.outline(r, alpha);
    this.dot(r.x, r.y, alpha);
    this.dot(r.x + r.w, r.y, alpha);
    this.dot(r.x, r.y + r.h, alpha);
    this.dot(r.x + r.w, r.y + r.h, alpha);
    if (label || r.w > 60) this.tag(`${Math.round(r.w)} × ${Math.round(r.h)}`, r.x + r.w / 2, r.y + r.h + 5, BLUE, alpha);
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
  private rulers(alpha: number, lit: number) {
    const c = this.ctx;
    const { vw, vh } = this;
    c.globalAlpha = alpha;
    c.fillStyle = this.dark ? "#1b1c1e" : "#ececea";
    c.fillRect(0, 0, vw, RULER);
    c.fillRect(0, 0, RULER, vh);
    c.globalAlpha = alpha * 0.55;
    c.fillStyle = BLUE;
    if (lit > 0) {
      c.fillRect(RULER, 0, (vw - RULER) * lit, RULER);
      c.fillRect(0, RULER, RULER, (vh - RULER) * lit);
    }
    c.globalAlpha = alpha * 0.7;
    c.strokeStyle = c.fillStyle = this.dark ? "#8b8e94" : "#85857f";
    c.lineWidth = 1;
    c.font = "8px system-ui, sans-serif";
    c.textAlign = "left";
    c.textBaseline = "top";
    c.beginPath();
    for (let x = 50; x < vw; x += 10) {
      c.moveTo(x + 0.5, RULER);
      c.lineTo(x + 0.5, RULER - (x % 100 ? 4 : 9));
      if (x % 100 === 0) c.fillText(String(x), x + 3, 2);
    }
    for (let y = 50; y < vh; y += 10) {
      c.moveTo(RULER, y + 0.5);
      c.lineTo(RULER - (y % 100 ? 4 : 9), y + 0.5);
    }
    c.stroke();
    c.globalAlpha = 1;
  }
  private cursor(a: Agent) {
    const c = this.ctx;
    if (a.x < -30 || a.x > this.vw + 30) return;
    c.save();
    c.translate(a.x, a.y);
    c.lineJoin = c.lineCap = "round";
    const edge = this.dark ? "#fff" : "#1c1c1a";
    if (a.tool === "arrow") {
      c.rotate(a.angle);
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
