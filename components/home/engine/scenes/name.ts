import { clamp, easeInOut, mix, part, seeded, smooth, TAU } from "../math";
import { LETTERS, NAME, TRACK } from "../letters";
import { HEAD } from "../timeline";
import { show, type Stage } from "../stage";

/** Letters are kept in the units of a 200px font: outlines are 1000 to the em. */
export const EM = 0.2;
/** Points on the skin of the pool. */
export const SKIN_POINTS = 24;

export interface Letter {
  char: string;
  row: 0 | 1;
  /** Where it is now, top left. */
  x: number;
  y: number;
  /** Width on the page, and size at 200px. */
  w: number;
  w0: number;
  h0: number;
  /** Scale: across, and down. */
  kx: number;
  ky: number;
  /** Turn, in radians, about its middle. */
  a: number;
  /** Where it belongs, and how far the pointer (or the way in) has carried it from there, on a spring. */
  hx: number;
  hy: number;
  px: number;
  py: number;
  pa: number;
  vx: number;
  vy: number;
  va: number;
  /** How much bigger than itself a pulse has made it, on a spring of its own. */
  swell: number;
  vs: number;
}

/** Everything the melting shader needs for one frame, in pixels. */
export interface Melt {
  boxes: { x: number; y: number; kx: number; ky: number; a: number }[];
  /** How far apart two shapes still grow a neck. */
  neck: number;
  grow: number;
  /** A line of paper around the letters, so the two names stay apart while they touch. */
  moat: number;
  /** 0: letters, 1: one pool. */
  pooled: number;
  phase: number;
  pool: { x: number; y: number; w: number; h: number };
  skin: Float32Array;
  amp: number;
}

/**
 * "TANISH" floats above the subtitle and "MISRA" below it, as if there were no gravity: each letter drifts and turns a
 * little on its own, and leans toward a finger or mouse. On scroll they turn to liquid: the strokes run toward each other
 * over the subtitle, neck together where they touch, and slump until only one smooth pool is left. The pool pulls together
 * and leaves with the scroll. One color throughout.
 */
export function createName(s: Stage) {
  const hero = s.el("hero"), text = s.el("hero-text"), drawn = s.el("name");
  const paths = new Map(Object.entries(LETTERS).map(([c, l]) => [c, new Path2D(l.d)]));
  const letters: Letter[] = NAME.flatMap((word, row) =>
    [...word].map((char) => ({ char, row: row as 0 | 1, x: 0, y: 0, w: 0, w0: LETTERS[char].w * EM, h0: LETTERS[char].h * EM, kx: 1, ky: 1, a: 0, hx: 0, hy: 0, px: 0, py: 0, pa: 0, vx: 0, vy: 0, va: 0, swell: 0, vs: 0 })),
  );
  /** Pixels to one font unit, the middle of the subtitle, and half the width of the longer name. */
  let em = 0.2, centre = 0, half = 0, words = 0, started = false;

  /* Melted, the name is a liquid with a skin: a ring of points joined by springs. Scrolling throws it, a finger dents it, and
     slow currents keep it from ever lying still. The body hangs on a spring too, so it lags the scroll and swings past. */
  const skin = { a: new Float32Array(SKIN_POINTS), v: new Float32Array(SKIN_POINTS), x: 0, y: 0, vx: 0, vy: 0 };
  const melt: Melt = { boxes: letters.map(() => ({ x: 0, y: 0, kx: 1, ky: 1, a: 0 })), neck: 0, grow: 0, moat: 0, pooled: 0, phase: 0, pool: { x: 0, y: 0, w: 1, h: 1 }, skin: skin.a, amp: 0 };

  /** What a finger or mouse is doing, for the sound: a knock or a pulse not yet heard (`pulse`: where, -1 to 1), and how
      much the pool is being stirred. */
  const touch = { knock: 0, stir: 0, pulse: null as number | null };
  /** Rings on their way out from where the reader clicked, and which letters each has reached. */
  let pulses: { x: number; y: number; at: number; reached: boolean[]; ring: SVGCircleElement }[] = [];
  /** One drawing for all the rings. A layer each, at this size, and the browser gave up painting the menu. */
  const ripples = s.el("ripples");
  // The engine before this one may have left rings on it.
  ripples.replaceChildren();
  let under = { x: 0, y: 0, in: false };

  /** The slow weightless drift of one letter: every one has its own periods, and each name also rises and sinks as a body. */
  const drift = (i: number, row: 0 | 1) => {
    if (s.still) return { x: 0, y: 0, a: 0 };
    const wave = (k: number) => Math.sin((s.time * TAU) / (5 + 3 * seeded(i * 7 + k)) + seeded(i * 13 + k) * TAU), far = em * 80;
    return { x: far * 0.35 * wave(1), y: far * wave(2) + far * 0.6 * Math.sin(s.time * 0.55 + row * 2.6), a: 0.13 * wave(3) };
  };

  return {
    letters,
    skin,
    touch,
    layout() {
      const { W, H, col, nav, wide } = s;
      const units = NAME.map((word) => [...word].reduce((a, c) => a + LETTERS[c].adv, TRACK * (word.length - 1)));
      // The same two limits as in home.css, so nothing jumps when this takes over.
      em = Math.min(((W - 2 * col) * (wide ? 0.8 : 0.92)) / units[0], ((H - nav) * 0.22) / 705);
      half = (units[0] * em) / 2;
      centre = text.offsetTop;
      words = text.offsetHeight / 2;
      const gap = H * 0.08, above = centre - text.offsetHeight / 2 - gap, below = centre + text.offsetHeight / 2 + gap + 705 * em;
      let i = 0;
      NAME.forEach((word, row) => {
        let pen = W / 2 - (units[row] * em) / 2;
        for (const c of word) {
          const o = letters[i++], l = LETTERS[c];
          o.kx = o.ky = em / EM;
          o.w = l.w * em;
          o.hx = pen + l.x * em;
          o.hy = (row ? below : above) - l.top * em;
          pen += (l.adv + TRACK) * em;
        }
      });
    },
    /** Take over from the letters in the HTML, from wherever they are. */
    start() {
      if (started) return;
      started = true;
      const origin = drawn.getBoundingClientRect();
      [...drawn.querySelectorAll("svg")].forEach((svg, i) => {
        const o = letters[i], box = svg.getBoundingClientRect();
        // Less the drift, which the first step adds on top: otherwise they would jump by it.
        const d = drift(i, o.row);
        o.px = box.left - origin.left - o.hx - d.x;
        o.py = box.top - origin.top - o.hy - d.y;
        o.pa = -d.a;
      });
      show(drawn, false);
    },
    step(dt: number) {
      /* How hard each name, as one body, is drawn to the pointer: most of the pull, so its letters don't pile up. */
      const body = [0, 1].map((row) => {
        const line = letters.filter((o) => o.row === row), first = line[0], last = line[line.length - 1];
        if (!s.pointer || s.still) return { x: 0, y: 0 };
        const dx = s.pointer.x - (first.hx + last.hx + last.w) / 2, dy = s.pointer.y - first.hy - (first.h0 * first.ky) / 2;
        const far = Math.hypot(dx, dy) || 1, pull = Math.min(em * 230, far * 0.35) * Math.exp(-far * far / (s.H * s.H * 0.3));
        return { x: (dx / far) * pull, y: (dy / far) * pull };
      });
      // A pulse kicks each letter as its ring arrives: away from the click, with a tip and a swell, weaker the farther off.
      const speed = Math.max(s.W, s.H) * 1.15;
      for (const wave of pulses) {
        const ring = (s.time - wave.at) * speed;
        letters.forEach((o, i) => {
          if (wave.reached[i]) return;
          const dx = o.x + o.w / 2 - wave.x, dy = o.y + (o.h0 * o.ky) / 2 - wave.y, far = Math.hypot(dx, dy);
          if (far > ring) return;
          wave.reached[i] = true;
          const force = Math.exp(-far / (s.W * 0.55));
          o.vx += (dx / (far || 1)) * em * 2600 * force;
          o.vy += (dy / (far || 1)) * em * 2600 * force;
          o.va += clamp(dx / (em * 700), -1, 1) * 3.4 * force;
          o.vs += 4.2 * force;
          // Many pulses at once do not add up past this: the names stay names.
          const top = em * 3600;
          o.vx = clamp(o.vx, -top, top);
          o.vy = clamp(o.vy, -top, top);
          o.va = clamp(o.va, -4, 4);
          o.vs = clamp(o.vs, -4.2, 4.2);
        });
      }
      // Neither name may be carried onto the subtitle.
      const most = s.H * 0.045;
      letters.forEach((o, i) => {
        let tx = body[o.row].x, ty = body[o.row].y, ta = 0;
        const d = drift(i, o.row);
        if (s.pointer && !s.still) {
          // On top of that, the letters closest to it lean in and tip.
          const dx = s.pointer.x - o.hx - o.w / 2, dy = s.pointer.y - o.hy - (o.h0 * o.ky) / 2;
          const reach = em * 900, near = Math.exp(-(dx * dx + dy * dy) / (reach * reach)), far = Math.hypot(dx, dy) || 1;
          const pull = Math.min(em * 110, far * 0.3) * near;
          tx += (dx / far) * pull;
          ty += (dy / far) * pull;
          ta = clamp(dx / reach, -1, 1) * 0.28 * near;
        }
        ty = o.row ? Math.max(ty, -most) : Math.min(ty, most);
        if (s.still) {
          o.px = o.py = o.pa = o.swell = o.vs = 0;
        } else {
          // Loose, as with nothing to stop it: it swings a little past and comes back.
          const w = 5.5, n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
          for (let q = 0; q < n; q++) {
            o.vx += ((tx - o.px) * w * w - o.vx * 1.1 * w) * h;
            o.vy += ((ty - o.py) * w * w - o.vy * 1.1 * w) * h;
            o.va += ((ta - o.pa) * w * w - o.va * 1.1 * w) * h;
            o.vs += (-o.swell * 196 - o.vs * 9) * h;
            o.swell = clamp(o.swell + o.vs * h, -0.18, 0.18);
            o.px += o.vx * h;
            o.py += o.vy * h;
            o.pa += o.va * h;
          }
        }
        o.x = o.hx + o.px + d.x;
        o.y = o.hy + o.py + d.y;
        o.a = o.pa + d.a;
        /* The words push back: the nearer a letter comes, the harder, so it slows and turns away and never lands on them. */
        const h = o.h0 * o.ky, tipped = (o.w * Math.abs(Math.sin(o.a))) / 2, soft = s.H * 0.045;
        const edge = centre + (o.row ? 1 : -1) * (words + s.H * 0.016);
        const room = o.row ? o.y - tipped - edge : edge - (o.y + h + tipped);
        if (room < soft) o.y += (o.row ? 1 : -1) * (soft * Math.exp((room - soft) / soft) - room);
      });
      if (s.still) return;
      touch.stir *= Math.exp(-dt / 0.15);
      const { W, H, wide, time, pointer } = s, { a, v } = skin;
      const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n, melted = smooth(part(s.r, 0.14, 0.4));
      skin.vy += clamp(s.dr * H, -60, 60) * 9;
      const tx = pointer ? clamp((pointer.x / W - 0.5) * 2, -1, 1) * W * 0.035 : 0, ty = pointer ? clamp(pointer.y / H - 0.5, -0.5, 0.5) * H * 0.05 : 0;
      for (let i = 0; i < SKIN_POINTS; i++) v[i] += Math.sin((i / SKIN_POINTS) * TAU) * clamp(s.dr * 14, -0.5, 0.5);
      for (let q = 0; q < n; q++) {
        skin.vx += ((tx + W * 0.012 * Math.sin(time * 0.7) - skin.x) * 42 - skin.vx * 4.2) * h;
        skin.vy += ((ty + H * 0.008 * Math.sin(time * 0.93 + 1) - skin.y) * 42 - skin.vy * 4.2) * h;
        skin.x += skin.vx * h;
        skin.y += skin.vy * h;
        let sum = 0;
        for (let i = 0; i < SKIN_POINTS; i++) {
          const g = (i / SKIN_POINTS) * TAU, pull = a[(i + SKIN_POINTS - 1) % SKIN_POINTS] + a[(i + 1) % SKIN_POINTS] - 2 * a[i];
          const flow = Math.sin(2 * g + time * 0.8) * 8 + Math.sin(3 * g - time * 1.15 + 1.3) * 7 + Math.sin(5 * g + time * 1.5 + 4) * (wide ? 9 : 4);
          v[i] += (pull * 150 - a[i] * 16 + flow * melted - v[i] * 2.6) * h;
        }
        for (let i = 0; i < SKIN_POINTS; i++) {
          a[i] = clamp(a[i] + v[i] * h, -1, 1);
          sum += a[i] / SKIN_POINTS;
        }
        // What goes in on one side comes out on another: the amount of liquid never changes.
        for (let i = 0; i < SKIN_POINTS; i++) a[i] -= sum;
      }
    },
    /** While the names float, a click anywhere sends a ring out from it, and every letter it crosses answers. */
    pulse(x: number, y: number) {
      if (s.still || s.r > 0.1 || s.time - (pulses.at(-1)?.at ?? -1) < 0.15) return;
      const ring = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      ring.setAttribute("cx", x.toFixed(1));
      ring.setAttribute("cy", y.toFixed(1));
      ring.setAttribute("r", "0");
      ripples.append(ring);
      pulses.push({ x, y, at: s.time, reached: [], ring });
      touch.pulse = (x / s.W) * 2 - 1;
    },
    /** A finger or mouse pushes the skin in, and the pool gives way a little. */
    dent(x: number, y: number) {
      if (s.still || s.r < 0.2 || s.r > HEAD) return;
      const p = melt.pool, dx = (x - p.x) / p.w, dy = (y - p.y) / p.h, g = Math.atan2(dy, dx);
      const far = Math.hypot(dx, dy), inside = far < 1.15;
      if (inside) {
        const mx = under.in ? clamp(x - under.x, -40, 40) : 0, my = under.in ? clamp(y - under.y, -40, 40) : 0;
        // Coming in, it shies away; after that it is carried along with the hand.
        if (!under.in) touch.knock = Math.max(touch.knock, 0.5);
        touch.stir = Math.min(1, touch.stir + Math.hypot(mx, my) / 60);
        skin.vx = clamp(skin.vx + (under.in ? mx * 5 : -dx * s.W * 0.08), -s.W * 0.18, s.W * 0.18);
        skin.vy = clamp(skin.vy + (under.in ? my * 5 : -dy * s.H * 0.1), -s.H * 0.25, s.H * 0.25);
      }
      under = { x, y, in: inside };
      const k = 1 - part(Math.abs(far - 1), 0, 0.7);
      if (k <= 0) return;
      for (let i = 0; i < SKIN_POINTS; i++) {
        const near = Math.cos((i / SKIN_POINTS) * TAU - g);
        if (near > 0.7) skin.v[i] -= k * (near - 0.7) * 3.2;
      }
    },
    /** Once melted, a click punches the pool: a deep dent on that side, and the body jumps away. In the middle it bursts into lobes instead. */
    poke(x: number, y: number) {
      if (s.still || s.r < 0.2 || s.r > HEAD) return;
      const p = melt.pool, dx = (x - p.x) / p.w, dy = (y - p.y) / p.h, far = Math.hypot(dx, dy), g = Math.atan2(dy, dx);
      if (far < 1.15) touch.knock = 1;
      const hit = 1 - part(far, 1.1, 1.6), side = smooth(part(far, 0.15, 0.6));
      for (let i = 0; i < SKIN_POINTS; i++) {
        const at = (i / SKIN_POINTS) * TAU - g;
        skin.v[i] += hit * (7 * (1 - side) * Math.cos(3 * at) - 12 * side * Math.max(0, Math.cos(at)) ** 4);
      }
      if (far > 0) {
        skin.vx -= (dx / far) * s.W * 0.34 * hit * side;
        skin.vy -= (dy / far) * s.H * 0.5 * hit * side;
      }
    },
    /** Places the letters. Draws them itself until the 3D is ready; after that the shader does, from the returned state. */
    draw(shader: boolean): Melt | null {
      const { r, W, H, unit, wide, still, time } = s;
      const on = show(hero, r < 0.7);
      pulses = pulses.filter((wave) => {
        const age = s.time - wave.at, keep = !still && r <= 0.15 && age < 0.9;
        if (keep) {
          wave.ring.setAttribute("r", (age * Math.max(W, H) * 1.15).toFixed(1));
          wave.ring.style.opacity = (0.45 * (1 - age / 0.9)).toFixed(3);
        } else wave.ring.remove();
        return keep;
      });
      if (on) hero.style.opacity = String(1 - smooth(part(r, 0.05, 0.15)));
      if (r >= HEAD) return null;
      // They stop floating as the scroll begins, then every stroke runs toward the other name until the two just touch.
      const settle = 1 - smooth(part(r, 0, 0.1)), pooled = H * (wide ? 0.2 : 0.18), sag = easeInOut(part(r, 0.2, 0.5)), pull = easeInOut(part(r, 0.02, 0.28));
      /* What the shader and the canvas draw this frame: the floating letters themselves are left alone. */
      const now = letters.map((o, j) => {
        // A swell grows it about its own middle.
        const k = 1 + o.swell * settle, h0 = o.h0 * o.ky * k, x = mix(o.hx, o.x, settle) - (o.w * (k - 1)) / 2, y = mix(o.hy, o.y, settle) - (o.h0 * o.ky * (k - 1)) / 2, base = y + h0;
        const tip = centre + (o.row ? -1 : 1) * H * (0.012 + 0.02 * Math.sin((o.hx / W) * 5.2 + 0.6 + (still ? 0 : time * 1.1)));
        const l = mix(h0, o.row ? base - tip : tip - y, pull);
        const h = mix(l, pooled * (1.02 + 0.12 * Math.sin(j * 2.1 + (still ? 0 : time * 0.9))), sag);
        const top = o.row ? mix(base, centre + pooled, sag) - h : mix(y, centre - pooled, sag);
        return { x, y: top, kx: o.kx * k, ky: h / o.h0, a: o.a * settle };
      });
      if (!shader) {
        const c = s.back;
        c.fillStyle = s.look.ink;
        c.globalAlpha = 1 - smooth(part(r, 0.5, HEAD + 0.02));
        letters.forEach((o, j) => {
          const n = now[j], w = o.w0 * n.kx, h = o.h0 * n.ky;
          c.save();
          c.translate(n.x + w / 2, n.y + h / 2);
          c.rotate(n.a);
          c.translate(-w / 2, -h / 2);
          c.scale(n.kx * EM, n.ky * EM);
          c.fill(paths.get(o.char)!);
          c.restore();
        });
        c.globalAlpha = 1;
        return null;
      }
      // What is left of the letters draws together, so it is inside the pool before it goes.
      const g = (1 - 0.08 * smooth(part(r, 0.26, 0.38))) * (1 - 0.42 * smooth(part(r, 0.405, 0.485)));
      now.forEach((n, i) => Object.assign(melt.boxes[i], { x: W / 2 + (n.x - W / 2) * g, y: centre + (n.y - centre) * g, kx: n.kx * g, ky: n.ky * g, a: n.a }));
      melt.neck = unit * mix(wide ? 0.12 : 0.06, wide ? 0.34 : 0.24, sag) * smooth(part(r, 0.1, 0.32));
      melt.grow = unit * (wide ? 0.05 : 0.035) * smooth(part(r, 0.24, 0.48));
      const drop = easeInOut(part(r, 0.5, 0.76)), fall = part(r, 0.62, HEAD + 0.02) ** 1.6, size = unit * (wide ? 0.12 : 0.11);
      const loose = smooth(part(r, 0.27, 0.46)), ph = mix(pooled * 1.12, size * (1 + 0.5 * fall), drop);
      const give = still ? 0 : ph * (wide ? 0.34 : 0.3) + melt.grow;
      const pw = mix(half - give * smooth(part(r, 0.34, 0.5)), size, drop);
      // It stretches along its own movement, and thins to make up for it.
      const stretch = clamp(skin.vy / (H * 2.2), -0.2, 0.2) * (1 - fall);
      melt.pooled = smooth(part(r, 0.33, 0.52));
      melt.phase = still ? 0 : time * 0.9;
      melt.pool = { x: W / 2 + skin.x * loose, y: centre - (centre + size * 2.2) * fall + skin.y * loose, w: pw * (1 - Math.abs(stretch) * 0.6 * drop), h: ph * (1 + Math.abs(stretch)) };
      melt.amp = still ? 0 : loose * Math.min(pw, ph) * mix(wide ? 0.5 : 0.32, 0.42, drop) * (1 - 0.5 * fall);
      melt.moat = 10 * part(r, 0.05, 0.1);
      return melt;
    },
  };
}
export type NameScene = ReturnType<typeof createName>;
/** Used by the sound: how much the skin is moving. */
export const unrest = (skin: { v: Float32Array }) => skin.v.reduce((a, v) => a + Math.abs(v), 0) / SKIN_POINTS;
