import { clamp, follow, part } from "../math";
import { createLines, createSwap } from "../reveal";
import type { Deep } from "../gl";
import type { SkillGroup } from "../../content";
import type { Stage } from "../stage";

export interface KeyState {
  /** Which group of skills it belongs to. */
  kind: number;
  /** Where it sits on the board. */
  x: number;
  z: number;
  /** How far down it is, on a spring, and how far its color has turned. */
  down: number;
  v: number;
  lit: number;
  held: boolean;
  /** When it was last pressed by hand: the press spreads over the board as a ring. */
  at: number;
}

/** Seconds between two groups, so a quick scroll still lights each one in turn. */
const BEAT = 0.16;

/**
 * The scroll plays the keyboard, one kind of skill at a time and always from the first. A thumb or mouse anywhere on it
 * presses what is underneath. Without 3D the skills are shown as the list screen readers get.
 */
export function createSkills(s: Stage, groups: SkillGroup[]) {
  const lines = createLines(s, s.el("skills"), 0.03), name = createSwap(s, s.el("kind"));
  let lit = 0, since = 0, finger = -1;
  const on = () => s.u > 12.9 && s.u < 15.35;
  const near = () => s.r > s.tl.hold.keys[0] - 0.1 && s.r < s.tl.hold.keys[1] + 0.1;
  const target = () => {
    const n = groups.length;
    return Math.min(n - 1, Math.floor(part(s.r, s.tl.kindAt(0), s.tl.kindAt(n)) * n));
  };
  const ring = (keys: KeyState[], k: KeyState) => {
    // It spreads by the clock, which stands still with reduced motion.
    if (s.still) return 0;
    let w = 0;
    for (const o of keys) {
      const t = s.time - o.at;
      if (t < 0 || t > 1.1) continue;
      const d = Math.hypot(k.x - o.x, k.z - o.z), x = t * 9 - d;
      w += Math.exp(-x * x * 1.2) * (1 - t / 1.1) * (d < 0.1 ? 0 : 1);
    }
    return Math.min(1.2, w);
  };

  /** The name of the group changes in the middle of the heading. The longest one decides how big the heading can be. */
  const fit = () => {
    const kind = s.el("kind"), title = kind.closest("h2");
    if (!title || !groups.length) return;
    title.style.removeProperty("--fit");
    const css = getComputedStyle(title), ink = document.createElement("canvas").getContext("2d")!;
    ink.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    // On a phone the end of the sentence has its own line.
    const line = kind.parentNode!, before = line.firstChild!.textContent, after = s.wide ? line.lastChild!.textContent : "";
    const widest = Math.max(...groups.map((g) => {
      const text = `${before} ${g.name} ${after}`.replace(/\s+/g, " ").trim();
      return ink.measureText(text).width + text.length * parseFloat(css.letterSpacing);
    }));
    title.style.setProperty("--fit", String(Math.min(1, title.clientWidth / widest)));
  };

  return {
    layout() {
      fit();
      name.measure();
      lines.layout();
    },
    on,
    get finger() {
      return finger;
    },
    /** The group the scroll has lit, or -1. */
    get group() {
      return on() && finger < 0 && near() ? lit : -1;
    },
    /** Returns whether a key is still moving. */
    step(dt: number, deep: Deep | null): boolean {
      if (!groups.length) return false;
      let busy = false;
      const to = target();
      if (s.still || s.r < s.tl.kindAt(0)) lit = to;
      else if (lit !== to) {
        busy = on();
        if (s.time - since > BEAT) {
          lit += Math.sign(to - lit);
          since = s.time;
        }
      }
      const keys = deep?.parts.keys?.states ?? [], live = on(), shown = near();
      keys.forEach((k, i) => {
        const held = live && i === finger;
        if (held && !k.held) k.at = s.time;
        k.held = held;
        const mine = live && finger < 0 && k.kind === lit && shown ? 1 : 0, down = held ? 1 : clamp(ring(keys, k) * 0.4 + mine * 0.3), color = held ? 1 : mine;
        if (s.still) {
          k.down = down;
          k.lit = color;
          return;
        }
        for (let n = 0, h = dt / 6; n < 6; n++) {
          k.v += ((down - k.down) * 620 - k.v * 30) * h;
          k.down += k.v * h;
        }
        k.lit += (color - k.lit) * follow(dt, 12);
        if (Math.abs(k.v) > 0.01 || Math.abs(down - k.down) > 0.01 || Math.abs(color - k.lit) > 0.01 || s.time - k.at < 1.2) busy = true;
      });
      if (live) name.to(groups[finger >= 0 ? (keys[finger]?.kind ?? lit) : lit].name);
      return busy && live;
    },
    /** What is under a finger or mouse at this point of the stage. */
    feel(deep: Deep | null, x: number, y: number) {
      const i = deep?.parts.keys && on() ? deep.parts.keys.at(x, y) : -1;
      if (i === finger) return;
      finger = i;
      if (i >= 0 && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(8);
      s.kick();
    },
    letGo() {
      if (finger < 0) return;
      finger = -1;
      s.kick();
    },
    draw() {
      // Without the keyboard coming up, the text is all there is to arrive, so it sets off sooner.
      if (groups.length) lines.draw(s.tl.hold.keys[0] - (s.deep ? 0.04 : 0.16), s.tl.hold.keys[1] + 0.16);
    },
  };
}
export type SkillsScene = ReturnType<typeof createSkills>;
