import { clamp, easeInOut, mix, part, smooth, TAU } from "../math";
import { LETTER_GAP, LETTERS, NAME } from "../letters";
import { HEAD } from "../timeline";
import { show, type Stage } from "../stage";

/** Letters are kept in the units of a 200px font: outlines are 1000 to the em. */
export const EM = 0.2;
/** Points on the skin of the pool. */
export const SKIN_POINTS = 24;

export interface Letter {
  char: string;
  row: 0 | 1;
  x: number;
  /** Width on the page, and size at 200px. */
  w: number;
  w0: number;
  h0: number;
  /** Stretch: across, and down. */
  kx: number;
  ky: number;
  y: number;
  /** Length of the letter as a share of the page, on a spring. */
  len: number;
  v: number;
}

/** Everything the melting shader needs for one frame, in pixels. */
export interface Melt {
  boxes: { x: number; y: number; kx: number; ky: number }[];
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
 * TANISH hangs from the top, MISRA stands on the bottom. They sway, and reach toward your finger. On scroll they turn to
 * liquid: the strokes run toward each other over the subtitle, neck together where they touch, and slump until only one
 * smooth pool is left. The pool pulls together and leaves with the scroll. One color throughout.
 */
export function createName(s: Stage) {
  const hero = s.el("hero"), text = s.el("hero-text"), drawn = s.el("name");
  const paths = new Map(Object.entries(LETTERS).map(([c, l]) => [c, new Path2D(l.d)]));
  const letters: Letter[] = NAME.flatMap((word, row) =>
    [...word].map((char) => ({ char, row: row as 0 | 1, x: 0, w: 0, w0: LETTERS[char].w * EM, h0: LETTERS[char].h * EM, kx: 1, ky: 1, y: 0, len: 0, v: 0 })),
  );
  let top = 0, rooms: [number, number] = [1, 1], started = false;
  /* The subtitle hangs between the two names like a ribbon: every letter keeps to the middle of the gap above and below it,
     leans along the slope there, and is drawn out where the gap opens and pressed flat where it closes. `near` says how much
     each letter of the name counts for it. */
  const ribbon = [...text.querySelectorAll<HTMLElement>("[data-letter]")].map((el) => ({ el, near: [] as number[], slope: [] as number[] }));
  let em = 1, eased = 0;

  /* Melted, the name is a liquid with a skin: a ring of points joined by springs. Scrolling throws it, a finger dents it, and
     slow currents keep it from ever lying still. The body hangs on a spring too, so it lags the scroll and swings past. */
  const skin = { a: new Float32Array(SKIN_POINTS), v: new Float32Array(SKIN_POINTS), x: 0, y: 0, vx: 0, vy: 0 };
  const melt: Melt = { boxes: letters.map(() => ({ x: 0, y: 0, kx: 1, ky: 1 })), neck: 0, grow: 0, moat: 0, pooled: 0, phase: 0, pool: { x: 0, y: 0, w: 1, h: 1 }, skin: skin.a, amp: 0 };

  const reach = (o: Letter) => {
    // One slow swell runs through both rows, so the letters sway together and the gap between them keeps its height.
    const wave = (s.wide ? 0.25 : 0.3) + (o.row ? -1 : 1) * (0.055 * Math.sin(s.time * 1.25 - (o.x / s.W) * 3.4) + 0.006 * Math.sin(s.time * 2.1 - (o.x / s.W) * 5));
    if (!s.pointer) return wave;
    // They follow a finger or mouse on their own half, and stop short of the subtitle.
    const d = (s.pointer.x - o.x - o.w / 2) / s.W, y = (o.row ? s.H - s.pointer.y : s.pointer.y) / s.H;
    return mix(wave, clamp(y, 0.13, 0.47), Math.exp(-d * d * 20) * (1 - smooth(part(y, 0.48, 0.62))));
  };
  const lengthOf = (o: Letter) => o.len * (s.H - s.nav) * 1.03 - (o.row ? 0 : 22);
  /** They never reach the lines between them: the last stretch gets shorter and shorter. */
  const short = (l: number, row: 0 | 1) => {
    const room = rooms[row], from = room * 0.88;
    return l < from ? l : room - (room - from) * Math.exp((from - l) / (room - from));
  };

  return {
    letters,
    skin,
    layout() {
      const { W, H, col } = s;
      for (const row of [0, 1] as const) {
        const line = letters.filter((o) => o.row === row);
        const k = (W - 2 * col - LETTER_GAP * (line.length - 1)) / line.reduce((a, o) => a + o.w0, 0);
        let x = col;
        for (const o of line) {
          o.kx = k;
          o.w = o.w0 * k;
          o.x = x;
          x += o.w + LETTER_GAP;
        }
      }
      top = s.nav + 28;
      const h = text.offsetHeight, gap = Math.max(8, H * 0.012), y = text.offsetTop - h / 2;
      rooms = [y - gap - top, H * 0.975 - (y + h + gap)];
      em = parseFloat(getComputedStyle(text).fontSize);
      const weigh = (x: number) => {
        const near = letters.map((l) => Math.exp(-(((x - l.x - l.w / 2) / (W * 0.1)) ** 2)));
        return near.map((n, i) => n / near.reduce((sum, m, j) => sum + (letters[j].row === letters[i].row ? m : 0), 0));
      };
      // offsetLeft counts from the paragraph: it is the one thing in there that is positioned.
      for (const o of ribbon) {
        const x = text.offsetLeft + o.el.offsetLeft + o.el.offsetWidth / 2, next = weigh(x + em);
        o.near = weigh(x);
        o.slope = weigh(x - em).map((n, i) => (next[i] - n) / 2);
      }
    },
    /** Take over from the letters in the HTML, at the length they have reached. */
    start() {
      if (started) return;
      started = true;
      const svg = [...drawn.querySelectorAll("svg")];
      letters.forEach((o, i) => {
        const h = svg[i]?.getBoundingClientRect().height || 0;
        o.len = (h + (o.row ? 0 : 22)) / ((s.H - s.nav) * 1.03);
      });
      show(drawn, false);
    },
    step(dt: number) {
      for (const o of letters) {
        const to = reach(o);
        if (s.still) {
          o.len = to;
          continue;
        }
        o.v += ((to - o.len) * 150 - o.v * 13) * dt;
        o.len += o.v * dt;
      }
      if (s.still) return;
      eased = Math.min(1, eased + dt / 1.2);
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
    /** A finger or mouse pushes the skin in. */
    dent(x: number, y: number) {
      if (s.still || s.r < 0.2 || s.r > HEAD) return;
      const p = melt.pool, dx = (x - p.x) / p.w, dy = (y - p.y) / p.h, g = Math.atan2(dy, dx);
      const k = 1 - part(Math.abs(Math.hypot(dx, dy) - 1), 0, 0.7);
      if (k <= 0) return;
      for (let i = 0; i < SKIN_POINTS; i++) {
        const near = Math.cos((i / SKIN_POINTS) * TAU - g);
        if (near > 0.7) skin.v[i] -= k * (near - 0.7) * 3.2;
      }
    },
    /** A click punches it: a deep dent on that side, and the body jumps away. In the middle it bursts into lobes instead. */
    poke(x: number, y: number) {
      if (s.still || s.r < 0.2 || s.r > HEAD) return;
      const p = melt.pool, dx = (x - p.x) / p.w, dy = (y - p.y) / p.h, far = Math.hypot(dx, dy), g = Math.atan2(dy, dx);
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
      if (on) hero.style.opacity = String(1 - smooth(part(r, 0.05, 0.15)));
      if (r < 0.15) {
        // How far each letter of the name is from its length at rest, in ems of the subtitle.
        const off = letters.map((o) => ((o.len - (wide ? 0.25 : 0.3)) * (H - s.nav)) / em), k = smooth(eased);
        for (const { el, near, slope } of ribbon) {
          let y = 0, lean = 0, shut = 0;
          for (let i = 0; i < off.length; i++) {
            const down = letters[i].row ? -off[i] : off[i];
            y += down * near[i];
            lean += down * slope[i];
            shut += off[i] * near[i];
          }
          y = Math.tanh(y * 0.55) * 0.75 * k;
          el.style.transform = still ? "" : `translateY(${y.toFixed(3)}em) rotate(${(Math.atan(lean * 0.6) * k).toFixed(4)}rad) scaleY(${(1 - clamp(shut * 0.16, -0.25, 0.25) * k).toFixed(3)})`;
        }
      }
      if (r >= HEAD) return null;
      const bottom = H * 0.975, full = bottom - top, middle = (top + bottom) / 2, pooled = H * (wide ? 0.2 : 0.18), sag = easeInOut(part(r, 0.2, 0.5));
      letters.forEach((o, j) => {
        // Every stroke grows toward the other name until the two just touch, along one slow wave.
        const meet = full * ((wide ? 0.512 : 0.5) + (o.row ? -1 : 1) * (wide ? 0.03 : 0.02) * Math.sin((o.x / W) * 5.2 + 0.6 + (still ? 0 : time * 1.1)));
        const l = mix(short(lengthOf(o), o.row), meet, easeInOut(part(r, 0.02, 0.28)));
        const h = mix(l, pooled * (1.02 + 0.12 * Math.sin(j * 2.1 + (still ? 0 : time * 0.9))), sag);
        o.y = o.row ? mix(bottom, middle + pooled, sag) - h : mix(top, middle - pooled, sag);
        o.ky = h / o.h0;
      });
      if (!shader) {
        const c = s.back;
        c.fillStyle = s.look.ink;
        c.globalAlpha = 1 - smooth(part(r, 0.5, HEAD + 0.02));
        for (const o of letters) {
          c.save();
          c.translate(o.x, o.y);
          c.scale(o.kx * EM, o.ky * EM);
          c.fill(paths.get(o.char)!);
          c.restore();
        }
        c.globalAlpha = 1;
        return null;
      }
      // What is left of the letters draws together, so it is inside the pool before it goes.
      const g = (1 - 0.08 * smooth(part(r, 0.26, 0.38))) * (1 - 0.42 * smooth(part(r, 0.405, 0.485)));
      letters.forEach((o, i) => Object.assign(melt.boxes[i], { x: W / 2 + (o.x - W / 2) * g, y: middle + (o.y - middle) * g, kx: o.kx * g, ky: o.ky * g }));
      melt.neck = unit * mix(wide ? 0.12 : 0.06, wide ? 0.34 : 0.24, sag) * smooth(part(r, 0.1, 0.32));
      melt.grow = unit * (wide ? 0.05 : 0.035) * smooth(part(r, 0.24, 0.48));
      const drop = easeInOut(part(r, 0.5, 0.76)), fall = part(r, 0.62, HEAD + 0.02) ** 1.6, size = unit * (wide ? 0.12 : 0.11);
      const loose = smooth(part(r, 0.27, 0.46)), ph = mix(pooled * 1.12, size * (1 + 0.5 * fall), drop);
      const give = still ? 0 : ph * (wide ? 0.34 : 0.3) + melt.grow;
      const pw = mix(W / 2 - s.col - give * smooth(part(r, 0.34, 0.5)), size, drop);
      // It stretches along its own movement, and thins to make up for it.
      const stretch = clamp(skin.vy / (H * 2.2), -0.2, 0.2) * (1 - fall);
      melt.pooled = smooth(part(r, 0.33, 0.52));
      melt.phase = still ? 0 : time * 0.9;
      melt.pool = { x: W / 2 + skin.x * loose, y: middle - (middle + size * 2.2) * fall + skin.y * loose, w: pw * (1 - Math.abs(stretch) * 0.6 * drop), h: ph * (1 + Math.abs(stretch)) };
      melt.amp = still ? 0 : loose * Math.min(pw, ph) * mix(wide ? 0.5 : 0.32, 0.42, drop) * (1 - 0.5 * fall);
      melt.moat = 10 * part(r, 0.05, 0.1);
      return melt;
    },
  };
}
export type NameScene = ReturnType<typeof createName>;
/** Used by the sound: how much the skin is moving. */
export const unrest = (skin: { v: Float32Array }) => skin.v.reduce((a, v) => a + Math.abs(v), 0) / SKIN_POINTS;
