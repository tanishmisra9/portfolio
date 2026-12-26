import { ICE_PHASE, move, type IcePhase } from "@/lib/state-machines";
import { clamp, mix, part, seeded, smooth, TAU } from "../math";
import { sheet, type Ctx, type Stage } from "../stage";
import { Z } from "../timeline";
import { CORNERS, drawCube, FACES } from "./cube";
import type { Liquid } from "./liquid";

/** Size of a drawn cube's picture, in half-cubes. */
const PICTURE = 3.6;
/** Pixels across the small copy of it that says where the ice is. */
const OUTLINE = 96;
/** How hard the ice falls, in screens per second squared. */
const FALL = 3;

interface Cube {
  phase: IcePhase;
  r: number;
  /** Which of the eight pictures. */
  look: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  vturn: number;
  /** How much of it is under the coffee. */
  under: number;
  touched: boolean;
  /** Lies still, and stays exactly where it is. */
  asleep: boolean;
}
/** In front: they knock each other about. */
interface Loose extends Cube {
  x0: number;
  /** Where it was at the start of the step, and the bounce it is owed. */
  px: number;
  py: number;
  bx: number;
  by: number;
  /** Seconds it has been slow, seconds since it first touched something, times it was woken. */
  calm: number;
  age: number;
  jolts: number;
}
/** Behind: they fall onto a grid tight enough to leave no gap. */
interface Rear extends Cube {
  tx: number;
  ty: number;
  tturn: number;
  dx: number;
  spin: number;
}
interface Pictures {
  cold: HTMLCanvasElement;
  wet: HTMLCanvasElement;
  coldRear: HTMLCanvasElement;
  wetRear: HTMLCanvasElement;
}

/**
 * The ice that fills the page: a small physics simulation. Cubes drop in, knock each other about and pile up, then coffee
 * rises through the pile. Once under, a cube is lighter than the drink around it, so it lifts off and rides the surface out
 * of the top. Scroll decides how many cubes have been let go and how high the coffee is; gravity does the rest. Scrolling
 * back before the coffee has come lifts them out again, the last one first.
 */
export function createPile(s: Stage, liquid: Liquid) {
  let rear: Rear[] = [], loose: Loose[] = [], pictures: Pictures[] = [], outlines: Uint8ClampedArray[] = [], radius = 1, half = 1, sinceLoose = 0, sinceRear = 0, back = 0, runs = 0;
  /** The hardest knock since the last frame, for the sound. */
  const knock = { v: 0, x: 0, silent: false };
  const hear = (v: number, x: number) => {
    if (v > knock.v) {
      knock.v = v;
      knock.x = x;
    }
  };
  const set = (o: Cube, to: IcePhase) => {
    if (o.phase !== to) o.phase = move(ICE_PHASE, o.phase, to);
  };
  const all = (): Cube[] => [...rear, ...loose];
  const any = () => rear.some((o) => o.phase !== "away") || loose.some((o) => o.phase !== "away");
  const landed = (o: Cube) => o.phase === "in" && (o.asleep || o.y < -o.r);
  /** Share of a cube under the coffee. A surface above the page counts three times, so cubes follow it out. */
  const sunk = (o: Cube, x: number) => {
    const v = liquid.level(clamp(x / s.W));
    return part((o.y + o.r - (v < 0 ? v * 3 : v) * s.H) / (2 * o.r), 0, 1);
  };

  /** Fewer cubes belong here now than there are: the last ones in go back up first, a few at a time, and the rest lie
      still. Turn around again and those on their way up simply fall back. */
  const liftOut = (list: Cube[], want: number, dt: number) => {
    let quota = back < 0 || s.u <= Z.lean[0] ? Math.ceil((dt * list.length) / 0.35) : 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i];
      if (i < want) {
        if (o.phase === "lifting") set(o, "in");
        else if (!quota) break;
      } else if (quota && o.phase === "in") {
        quota--;
        set(o, "lifting");
        o.asleep = o.touched = false;
        o.under = 0;
        o.vy = Math.min(0, o.vy);
        o.vx *= 0.3;
      }
    }
  };

  const stepRear = (dt: number, p: number, wet: boolean): boolean => {
    const T = s.V, want = Math.ceil(rear.length * part(p, 0.46, 1) ** 1.3), g = T * FALL;
    let live = false;
    sinceRear += dt;
    if (!wet) liftOut(rear, want, dt);
    rear.forEach((o, i) => {
      if (i < want && o.phase === "away" && sinceRear > 1.3 / rear.length) {
        sinceRear = 0;
        set(o, "in");
        Object.assign(o, { y: -half * (1.8 + seeded(i + 13) * 0.8), vy: T * 0.4, under: 0, touched: false, asleep: false });
      }
      if (o.phase === "draining") set(o, "in");
      if (o.phase === "away") return;
      const place = () => {
        const k = (o.ty - o.y) / T;
        o.x = o.tx + o.dx * k;
        o.turn = o.tturn + o.spin * k;
      };
      if (o.phase === "lifting") {
        live = true;
        o.vy = Math.max(-T * 2.8, o.vy - g * 1.1 * dt);
        o.y += o.vy * dt;
        place();
        if (o.y < -half * 2) set(o, "away");
        return;
      }
      if (wet) {
        o.under = sunk(o, o.tx);
        if (o.under > 0) o.asleep = false;
      }
      if (o.asleep) return;
      live = true;
      const drag = Math.exp(-dt * 4.6 * o.under), lift = o.under ? T * 4.6 * (1 - 1.9 * o.under) * (o.under > 0.9 && liquid.top < -0.25 ? 2.3 : 1) : g;
      o.vy = clamp((o.vy + lift * dt) * drag, -T * 2.6, T * 3.4);
      o.y += o.vy * dt;
      if (o.y >= o.ty) {
        o.y = o.ty;
        o.touched = true;
        if (o.vy > T * 0.45) {
          hear(o.vy * 0.7, o.x);
          o.vy *= -0.16;
        } else {
          o.vy = 0;
          if (!wet) o.asleep = true;
        }
      }
      if (o.y < -T * 1.3) {
        o.y = -T * 1.3;
        o.vy = 0;
      }
      place();
    });
    return live;
  };

  /** Pushes overlapping cubes apart. A hard knock jolts one that had come to rest, and both spring back a little. */
  const collide = (T: Loose[], h: number, first: boolean, wet: boolean) => {
    const { W, V } = s;
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
      const a = T[i], b = T[j];
      if (a.asleep && b.asleep) continue;
      const dx = b.x - a.x, dy = b.y - a.y, m = a.r + b.r;
      if (Math.abs(dx) > m || Math.abs(dy) > m) continue;
      const d = Math.hypot(dx, dy) || 1;
      if (d >= m) continue;
      const nx = dx / d, ny = dy / d, hit = (a.asleep ? 0 : a.vx * nx + a.vy * ny) - (b.asleep ? 0 : b.vx * nx + b.vy * ny);
      if (first && hit > V * 0.33) {
        hear(hit, (a.x + b.x) / 2);
        const e = hit * 0.24;
        if (!a.asleep) {
          a.bx -= nx * e;
          a.by -= ny * e;
        }
        if (!b.asleep) {
          b.bx += nx * e;
          b.by += ny * e;
        }
        if (hit > V * 0.75 && !wet) for (const o of [a, b]) if (o.asleep && o.jolts < 2) {
          o.asleep = false;
          o.calm = 0.12;
          o.jolts++;
        }
      }
      a.touched = b.touched = true;
      const push = Math.min(m - d, radius * 0.2), wa = a.asleep ? 0 : b.asleep ? 1 : 0.5, wb = 1 - wa;
      a.x -= nx * push * wa;
      a.y -= ny * push * wa;
      b.x += nx * push * wb;
      b.y += ny * push * wb;
      const rub = ((b.x - b.px - a.x + a.px) * -ny + (b.y - b.py - a.y + a.py) * nx) * 0.2;
      if (!a.asleep) {
        a.x -= ny * rub * wa;
        a.y += nx * rub * wa;
        a.vturn += (rub / h / a.r) * 0.35;
      }
      if (!b.asleep) {
        b.x += ny * rub * wb;
        b.y -= nx * rub * wb;
        b.vturn += (rub / h / b.r) * 0.35;
      }
    }
    for (const o of T) {
      if (o.asleep) continue;
      o.x = clamp(o.x, o.r * 0.5, W - o.r * 0.5);
      const floor = V - o.r * 0.62;
      if (o.y <= floor) continue;
      if (first && o.vy > V * 0.33) {
        hear(o.vy, o.x);
        o.by -= o.vy * 0.26;
      }
      o.touched = true;
      o.y = floor;
      o.x -= (o.x - o.px) * 0.3;
      o.vturn = mix(o.vturn, (o.x - o.px) / h / o.r, 0.25);
    }
  };

  const me = {
    knock,
    any,
    /** Every cube has come to rest, or has floated out. */
    ready: () => loose.every(landed) && rear.every(landed),
    /** Whether there is ice at this spot, by the outline of the pictures themselves: a circle was wrong on one side or the other. */
    covers: (x: number, y: number) => outlines.length > 0 && [...loose, ...rear].some((o) => {
      const z = (half * PICTURE * o.r) / radius, dx = (x - o.x) / z, dy = (y - o.y) / z;
      if (o.phase === "away" || dx * dx + dy * dy > 0.5) return false;
      const cos = Math.cos(o.turn), sin = Math.sin(o.turn), px = Math.floor((dx * cos + dy * sin + 0.5) * OUTLINE), py = Math.floor((dy * cos - dx * sin + 0.5) * OUTLINE);
      return px >= 0 && px < OUTLINE && py >= 0 && py < OUTLINE && outlines[o.look][(py * OUTLINE + px) * 4 + 3] > 127;
    }),
    layout() {
      const { W, V: T, unit, wide } = s, n = wide ? 42 : 34;
      radius = Math.sqrt((1.24 * W * T) / (Math.PI * n));
      half = radius / 0.68;
      loose = Array.from({ length: n }, (_, i): Loose => ({
        phase: "away", r: radius * (0.84 + 0.32 * seeded(i + 61)), look: i % 8, x0: W * (0.08 + 0.84 * ((i * 0.618 + 0.31) % 1)), x: 0, y: -9e3, px: 0, py: -9e3, bx: 0, by: 0,
        vx: 0, vy: 0, turn: seeded(i + 5) * 6, vturn: 0, under: 0, touched: false, asleep: false, calm: 0, age: 0, jolts: 0,
      }));
      // The second row falls in from the bottom up, so the page disappears behind real cubes and its color never changes.
      const step = half * 1.42, high = step * 0.866, rows = Math.ceil((T + half * 0.5) / high) + 1, cols = Math.ceil((W + half * 0.8) / step) + 1;
      rear = [];
      for (let q = 0; q < rows; q++) {
        const line = Array.from({ length: cols }, (_, c) => [(c - (cols - 1) / 2 + (q % 2 ? 0.25 : -0.25)) * step + W / 2, T - half * 0.45 - q * high, seeded(q * 31 + c * 7 + 3)]).sort((a, b) => a[2] - b[2]);
        for (const [x, y, z] of line) {
          const i = rear.length;
          rear.push({
            phase: "away", r: radius * (1 + 0.08 * z), look: (i * 3 + q) % 8, tx: x, ty: y, tturn: z * TAU, dx: (seeded(i + 77) - 0.5) * unit * 0.1, spin: (seeded(i + 91) - 0.5) * 5,
            x, y: -9e3, vx: 0, vy: 0, turn: 0, vturn: 0, under: 0, touched: false, asleep: false,
          });
        }
      }
    },
    /** Eight cubes seen from different sides, drawn once each in four materials. */
    async build(pause: () => Promise<void>) {
      const { look, dpr } = s, size = half * PICTURE, next: Pictures[] = [], run = ++runs;
      for (let i = 0; i < 8; i++) {
        const a = 0.5 + 0.14 * i, b = (i % 2 ? -1 : 1) * (0.42 + 0.3 * seeded(i + 3)), ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
        const p = CORNERS.map(([X, Y, Q]) => {
          const z = Q * ca - X * sa;
          return [size / 2 + (X * ca + Q * sa) * half, size / 2 + (Y * cb - z * sb) * half, Y * sb + z * cb];
        });
        const mid = (f: number[], k: number) => f.reduce((t, j) => t + p[j][k], 0) / 4;
        const near = [...FACES].sort((m, n) => mid(m, 2) - mid(n, 2)).slice(3).sort((m, n) => mid(m, 1) - mid(n, 1));
        // Its body is the color it sits in, each side catching the light differently. That keeps cubes behind from showing through.
        const picture = (tones: string[], cold: boolean) => sheet(size * dpr, size * dpr, (c) => {
          c.scale(dpr, dpr);
          c.lineJoin = "round";
          const face = (f: number[], cx: number, cy: number, k: number) => {
            c.beginPath();
            for (const j of f) c.lineTo(mix(cx, p[j][0], k), mix(cy, p[j][1], k));
            c.closePath();
            c.fill();
            c.stroke();
          };
          c.lineWidth = half * 0.34;
          c.fillStyle = c.strokeStyle = tones[1];
          for (const f of near) face(f, size / 2, size / 2, 0.83);
          c.lineWidth = half * 0.2;
          near.forEach((f, q) => {
            c.fillStyle = c.strokeStyle = tones[q];
            face(f, mid(f, 0), mid(f, 1), 0.86);
          });
          drawCube(c, size / 2, size / 2, half, a, b, (cold ? 0.8 : 0.82) * (look.day ? 1 : 0.55), cold ? "cold" : "smooth");
        });
        next.push({ cold: picture(look.ice, true), wet: picture(look.iceWet, false), coldRear: picture(look.iceRear, true), wetRear: picture(look.iceWetRear, false) });
        await pause();
      }
      // A theme switch can overtake a resize. Only the latest one counts.
      if (run !== runs) return;
      pictures = next;
      outlines = next.map(({ cold }) => {
        let data = new Uint8ClampedArray();
        sheet(OUTLINE, OUTLINE, (c) => {
          c.drawImage(cold, 0, 0, OUTLINE, OUTLINE);
          data = c.getImageData(0, 0, OUTLINE, OUTLINE).data;
        }, { willReadFrequently: true });
        return data;
      });
    },
    /** `back`: negative while the reader is scrolling up. Returns whether anything moves. */
    step(dt: number, direction: number): boolean {
      back = direction;
      const { V: T, unit, u } = s;
      if (liquid.homeward) {
        let on = false;
        for (const o of all()) {
          if (o.phase === "away") continue;
          on = true;
          o.vy += T * 2.6 * dt;
          o.y += o.vy * dt;
          o.x += o.vx * dt;
          o.turn += o.vturn * dt;
          if (o.y > T + half * 2) set(o, "away");
        }
        return on || liquid.cap > 0.05;
      }
      // A few first, then more and more of them.
      const p = part(u, ...Z.lean), want = Math.ceil(loose.length * part(p, 0.42, 1) ** 1.35), g = T * FALL, steps = 4, h = dt / steps, wet = liquid.amount > 0.02 && u < Z.coffee[1];
      sinceLoose += dt;
      if (!wet) liftOut(loose, want, dt);
      loose.forEach((o, i) => {
        if (i < want && o.phase === "away" && sinceLoose > 0.04) {
          sinceLoose = 0;
          set(o, "in");
          Object.assign(o, { x: o.x0, y: -o.r * 1.4 - seeded(i + 41) * T * 0.22, vx: (seeded(i + 17) - 0.5) * unit * 0.32, vy: T * 0.4, vturn: (seeded(i + 29) - 0.5) * 8, calm: 0, asleep: false, touched: false, under: 0, jolts: 0, age: 0 });
        }
        if (o.phase === "draining") set(o, "in");
      });
      const rearMoves = stepRear(dt, p, wet), L = loose.filter((o) => o.phase !== "away");
      if (!L.length) return rearMoves;
      const above = wet && liquid.top < -0.25, D = L.filter((o) => o.phase === "in");
      // The coffee wakes them as it gets near.
      if (wet) for (const o of D) if (o.asleep && o.y + o.r * 1.6 > (liquid.level(clamp(o.x / s.W)) - 0.12) * s.H) {
        o.asleep = false;
        o.calm = 0;
      }
      for (let n = 0; n < steps; n++) {
        for (const o of L) {
          o.px = o.x;
          o.py = o.y;
          o.bx = o.by = 0;
          if (o.asleep) continue;
          let pull = g;
          if (o.phase === "lifting") pull = -g * 1.1;
          else if (!wet) o.under = 0;
          else {
            o.under = sunk(o, o.x);
            if (o.under) pull = T * 4.6 * (1 - 1.9 * o.under);
            const drag = Math.exp(-h * 4.6 * o.under);
            o.vx = o.vx * drag + Math.sin(s.time * 1.7 + o.x0) * unit * 0.1 * o.under * h;
            o.vy *= drag;
            o.vturn *= drag;
          }
          if (above && pull < 0) pull *= 2.3;
          o.vy = clamp(o.vy + pull * h, -T * 2.6, T * 3.4);
          o.x += o.vx * h;
          o.y += o.vy * h;
        }
        const touching = above ? D.filter((o) => o.y >= o.r * 0.9) : D;
        for (let k = 0; k < 4; k++) collide(touching, h, k === 0, wet);
        for (const o of L) {
          if (o.asleep) continue;
          // Heavy ice: a knock moves it over a little, it never skates across the pile.
          if (o.touched && !wet) {
            const m = unit * 0.42 * h;
            o.x = clamp(o.x, o.px - m, o.px + m);
            o.bx = clamp(o.bx, -unit * 0.2, unit * 0.2);
          }
          o.vx = (o.x - o.px) / h + o.bx;
          o.vy = (o.y - o.py) / h + o.by;
          o.turn += o.vturn * h;
          if (o.touched && !wet) {
            o.vx *= 0.93;
            o.vturn *= 0.94;
          } else o.vturn *= 0.992;
          if (o.phase === "lifting" && o.y < -o.r * 1.6) set(o, "away");
          if (o.y < -T * 1.3) {
            o.y = -T * 1.3;
            o.vy = Math.max(0, o.vy);
          }
        }
      }
      let live = wet || rearMoves || L.some((o) => o.phase === "lifting");
      // Once a cube has come to rest it stays exactly where it is.
      for (const o of D) {
        if (o.asleep) continue;
        live = true;
        if (wet) continue;
        const v = Math.hypot(o.vx, o.vy);
        o.calm = o.touched && v < T * 0.16 ? o.calm + dt : Math.max(0, o.calm - dt);
        if (o.touched) o.age += dt;
        if (o.calm > 0.1 || (o.age > 1.2 && v < T * 0.3)) {
          o.asleep = true;
          o.vx = o.vy = o.vturn = 0;
        }
      }
      return live;
    },
    clear() {
      for (const o of all()) set(o, "away");
    },
    /** The coffee is going: what is still here drops out through the bottom. */
    drain() {
      for (const o of all()) {
        if (o.phase === "away") continue;
        if (liquid.top < -0.05 && o.y < 0) set(o, "away");
        else {
          set(o, "draining");
          o.asleep = o.touched = false;
        }
      }
    },
    /** After a jump, or with reduced motion: straight to where they would have come to rest. */
    settle() {
      const { u } = s, { amount } = liquid;
      knock.silent = true;
      me.clear();
      // This far under, all of it has long floated out of the top. Working that out step by step dropped a frame.
      if (u >= Z.coffee[0] && amount > 2) {
        for (const o of all()) {
          set(o, "in");
          Object.assign(o, { y: -s.V * 1.3, vx: 0, vy: 0, vturn: 0, under: 1, touched: false, asleep: false });
        }
        return;
      }
      liquid.amount = 0;
      if (u >= Z.coffee[0]) s.u = Z.lean[1] + 0.01;
      for (let i = 0; i < 290; i++) me.step(1 / 60, back);
      if (u >= Z.coffee[0]) {
        s.u = u;
        liquid.amount = amount;
        for (let i = 0; i < 200; i++) me.step(1 / 60, back);
      }
      liquid.amount = amount;
    },
    draw(c: Ctx) {
      if (!pictures.length) return;
      const size = half * PICTURE;
      const stamp = (o: Cube, cold: "cold" | "coldRear", wet: "wet" | "wetRear") => {
        if (o.phase === "away" || o.y < -size / 2 || o.y > s.V + size / 2) return;
        const z = (size * o.r) / radius, under = smooth(o.under);
        c.save();
        c.translate(o.x, o.y);
        c.rotate(o.turn);
        if (under < 1) c.drawImage(pictures[o.look][cold], -z / 2, -z / 2, z, z);
        if (under > 0.01) {
          c.globalAlpha = under;
          c.drawImage(pictures[o.look][wet], -z / 2, -z / 2, z, z);
        }
        c.restore();
      };
      for (const o of rear) stamp(o, "coldRear", "wetRear");
      // Every sixth cube is nearest to you, so it is drawn last.
      loose.forEach((o, i) => i % 6 !== 2 && stamp(o, "cold", "wet"));
      loose.forEach((o, i) => i % 6 === 2 && stamp(o, "cold", "wet"));
    },
  };
  return me;
}
export type Pile = ReturnType<typeof createPile>;
