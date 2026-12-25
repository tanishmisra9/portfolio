import { easeInOut, clamp, follow, mix } from "./math";
import type { Stage } from "./stage";
import type { StopId } from "./timeline";

/** Screens per second it carries the page at. */
const CARRY = 0.3;
/** The sections the "back up" button offers, in page order. */
const STOPS: [StopId, string][] = [
  ["top", "Top"], ["f1", "F1"], ["telogify", "Telogify"], ["coffee", "Coffee"], ["candle", "Candle"], ["toyota", "Toyota"], ["skills", "Skills"],
  ["projects", "Projects"], ["experience", "Experience"], ["education", "Education"], ["certifications", "Certifications"], ["photos", "Photos"],
];

export interface GuideOptions {
  signal: AbortSignal;
  /** Where the page starts in the document, in pixels. */
  top(): number;
  /** Sections that have nothing in them are not offered. */
  has(id: StopId): boolean;
  offer(label: string | null): void;
}

/**
 * Guided scroll. Between two sections the page carries on by itself, once you have started: only when your own scroll has
 * stopped, only in the second half of the way, and slowly. It stops where the next thing is ready to read. A touch, a
 * click, a key or scrolling back stops it, and it waits until you scroll forward again. Going back up, the stretches between
 * sections are pure travel, so there it settles back to the last thing there was to read. Off with reduced motion.
 */
export function createGuide(s: Stage, { signal, top, has, offer }: GuideOptions) {
  const at = () => (scrollY - top()) / s.H;
  const to = (y: number) => scrollTo({ top: y, behavior: "instant" });
  let armed = 0, touching = false, lastInput = 0, push: { y: number; v: number; to: number } | null = null, before = 0, speed = 0, touchY = 0;
  let seen = 0, climbed = 0, offered: StopId | null | undefined, ride = 0, rideFrame = 0;

  const letGo = () => {
    armed = 0;
    push = null;
  };
  const endRide = () => {
    cancelAnimationFrame(rideFrame);
    ride = 0;
  };
  const overSheets = () => at() > s.tl.index.from + 0.3 && at() < s.tl.index.end + 0.7;

  addEventListener("wheel", (e) => {
    lastInput = performance.now();
    if (ride) endRide();
    const way = Math.sign(e.deltaY);
    // Behind the open menu the page is inert, and stays where it is.
    if (!way || e.ctrlKey || s.el("track").hasAttribute("inert")) return;
    push = null;
    armed = way;
    // Going back up is quicker than coming down: the wheel covers two and a half times the distance.
    if (way < 0 && !s.still && !overSheets()) scrollBy({ top: Math.max(e.deltaY, -240) * 1.5, behavior: "instant" });
  }, { passive: true, signal });
  addEventListener("touchstart", (e) => {
    touching = true;
    touchY = scrollY;
    if (ride && !(e.target as Element).closest?.("[data-back-up]")) endRide();
    letGo();
  }, { passive: true, signal });
  for (const n of ["touchend", "touchcancel"] as const) addEventListener(n, (e) => {
    touching = e.touches.length > 0;
    lastInput = performance.now();
    armed = touching ? 0 : scrollY > touchY + 3 ? 1 : scrollY < touchY - 3 ? -1 : 0;
  }, { passive: true, signal });
  addEventListener("mousedown", letGo, { signal });
  addEventListener("keydown", (e) => {
    lastInput = performance.now();
    if (ride) endRide();
    if (e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) armed = 1;
    else if (e.key === "ArrowUp" || e.key === "PageUp" || e.key === " ") armed = -1;
    else letGo();
  }, { signal });

  /** On the way back up, the bar offers the section above by name. */
  const consider = () => {
    const y = scrollY, d = y - seen;
    seen = y;
    if (ride) return;
    climbed = d < 0 ? climbed - d : d > 2 ? 0 : climbed;
    const w = at(), next = climbed > s.H * 0.3 && w > 1.2 ? STOPS.filter(([id]) => has(id) && s.tl.stop[id] < w - 0.6).pop() : undefined;
    const id = next?.[0] ?? null;
    if (id === offered) return;
    offered = id;
    offer(next?.[1] ?? null);
  };
  addEventListener("scroll", consider, { passive: true, signal });
  signal.addEventListener("abort", endRide);

  return {
    /** Something else takes the page somewhere: nothing here may still be moving it. */
    stop() {
      letGo();
      endRide();
    },
    /** Glides to the section the button names. */
    up() {
      if (!offered) return;
      letGo();
      endRide();
      const from = scrollY, goal = s.tl.stop[offered] * s.H + top(), start = performance.now(), id = ++ride, long = s.still ? 1 : Math.min(1100, 520 + ((from - goal) / s.H) * 110);
      const go = (now: number) => {
        if (id !== ride) return;
        const k = clamp((now - start) / long);
        to(mix(from, goal, easeInOut(k)));
        if (k < 1) rideFrame = requestAnimationFrame(go);
        else {
          ride = 0;
          climbed = s.H;
          seen = scrollY;
          consider();
        }
      };
      rideFrame = requestAnimationFrame(go);
    },
    /** One frame. Returns whether it still has something to do. */
    step(now: number, dt: number): boolean {
      const w = at(), v = (w - before) / dt;
      speed = v * speed < 0 ? v * 0.3 : speed + (v - speed) * follow(dt, 21.4);
      before = w;
      if (s.still || !armed || touching || ride) {
        push = null;
        return false;
      }
      const quiet = now - lastInput >= 260 && Math.abs(speed) <= 0.12, down = armed > 0, H = s.H;
      if (push && (down ? w >= push.to - 0.004 : w <= push.to + 0.004)) letGo();
      else if (!push) {
        const zone = down ? s.tl.zones.find(([a, b]) => w >= mix(a, b, 0.5) && w < b - 0.04) : s.tl.zonesUp.find(([a, b]) => w > a + 0.05 && w <= mix(a, b, 0.5));
        if (zone && quiet) push = { y: scrollY, v: 0, to: zone[down ? 1 : 0] };
      }
      if (!push) return armed !== 0 && (now - lastInput < 700 || Math.abs(speed) > 0.04);
      // Any scroll of the reader's own the other way ends it.
      if (down ? scrollY < push.y - 3 : scrollY > push.y + H * 0.12) {
        letGo();
        return false;
      }
      if (down ? scrollY > push.y + 3 : Math.abs(scrollY - push.y) > 3) push.y = scrollY;
      const left = Math.max(0, down ? push.to - w : w - push.to), goal = down ? CARRY * Math.min(1, 0.06 + Math.sqrt(left / 0.55)) : CARRY * 1.25 * Math.min(1, 0.05 + Math.sqrt(left / 0.6));
      push.v += (goal - push.v) * follow(dt, goal < push.v ? 12 : down ? 2.6 : 3.6);
      push.y = down ? push.y + push.v * H * dt : Math.max(push.to * H + top(), push.y - push.v * H * dt);
      to(push.y);
      return true;
    },
  };
}
export type Guide = ReturnType<typeof createGuide>;
