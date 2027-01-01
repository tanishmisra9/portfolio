import { clamp, follow, mix, part, rgba, seeded, smooth } from "../math";
import { fitLine, show, wipe, type Stage } from "../stage";
import { depth, DEPTH, FILL, poured, Z } from "../timeline";
import { drawCube } from "./cube";
import type { Liquid, LiquidLook } from "./liquid";
import type { Pile } from "./pile";
import { createFigure, risen } from "./telogify";

/** How deep each fact is, in screens. */
const FACTS_AT = [1.22, 1.95];
/** How the shader stretches depth into color. */
const SHADE = (1.22 * 5) / (DEPTH - FILL);
/** Where each cube waits: most of them by the headline, a few on the way down. On a phone they keep to the gaps between the figures. */
const DEPTHS = [1.58, 1.61, 1.64, 1.67, 1.7, 1.73, 1.76, 1.79, 2.36, 2.46, 2.6];
const DEPTHS_WIDE = [1.2, 1.27, 1.33, 1.4, 1.46, 1.53, 1.6, 1.72, 1.9, 2.12, 2.36];

interface Float {
  /** Turn, share of the scroll it moves at, easing. */
  a: number;
  b: number;
  rate: number;
  ease: number;
  /** Size, as a share of the page. */
  s: number;
  /** How far down the coffee it believes you are. */
  k: number;
  /** How far it has risen by itself. */
  up: number;
  /** Where its own place is, and where it is drawn, in pixels. */
  y0: number | null;
  X: number;
  Y: number;
  S: number;
}
interface Drifting extends Float {
  x: number;
  row: number;
  column: number;
  /** Pushed by a finger. */
  push: number;
  vpush: number;
}
interface Front extends Float {
  x: number;
  y: number;
  wideX: number;
  wideY: number;
}

/** Pace, starting point and tilt in degrees of each floating word. Long words tilt less. */
const BOB = [[1.24, 0, 6.5], [1, 1.9, 4.6], [0.86, 3.7, 2.8], [1.12, 5.2, 4.8], [0.78, 2.6, 2.8]];

/**
 * Inside the coffee. Three things move at three speeds: the words go at the pace of the scroll, the coffee comes up faster
 * and overtakes them, and each piece of ice drifts at its own.
 */
export function createCoffee(s: Stage, liquid: Liquid, pile: Pile) {
  const line = s.el("coffee-line"), lineBox = line.firstElementChild as HTMLElement, words = [...line.querySelectorAll<HTMLElement>("[data-word]")];
  const section = s.el("coffee"), facts = [...section.querySelectorAll<HTMLElement>("[data-fact]")], figures = facts.map((el) => createFigure(s, el));
  let sizes: { w: number; h: number }[] = [], places: { x: number; y: number; w: number; h: number }[] = [], textSize = 1, sink = 0;

  const cubes: Drifting[] = Array.from({ length: DEPTHS.length }, (_, n) => {
    const i = n + 7;
    return {
      x: 0.1 + 0.8 * ((i * 0.618 + 0.1) % 1), row: DEPTHS[n], s: ([0.12, 0.09][n] ?? [0.16, 0.1, 0.135, 0.08, 0.15][i % 5]) + 0.02 * seeded(i + 3), a: seeded(i) * 6, b: seeded(i + 7) * 6,
      column: 0, push: 0, vpush: 0, k: 0, ease: 4 + seeded(i + 50) * 7, rate: 0.72 + seeded(i + 90) * 0.62, up: 0, y0: null, X: 0, Y: 0, S: 1,
    };
  });
  /* Ice that floats in front of the coffee line. Nearer things move faster: these pass the words, the words pass the cubes
     behind them. x and y are where each rests while the line is read. */
  const front: Front[] = [[0.87, 0.33, 0.2, 1.75, 5, 0.9, 0.7], [0.12, 0.775, 0.155, 1.4, 8, 0.05, 0.86], [0.76, 0.64, 0.105, 2.1, 3.8, 0.85, 0.2], [0.4, 0.2, 0.08, 1.25, 10, 0.4, 0.87]].map(
    ([x, y, size, rate, ease, wideX, wideY], i) => ({ x, y, wideX, wideY, s: size, rate, ease, k: 0, a: 1.1 + i * 1.7, b: 0.5 + i * 2.3, up: 0, y0: null, X: 0, Y: 0, S: 1 }),
  );
  const early = (amount: number) => clamp(amount, 0, 2.3);
  const bubbles = Array.from({ length: 12 }, (_, i) => ({ x: seeded(i + 20), y: seeded(i + 80), r: 1.5 + seeded(i + 33) * 4.5, v: 0.05 + seeded(i) * 0.09 }));

  /** Left edge of fact `i`: on a desktop they take turns, right then left. */
  const factLeft = (i: number) => (s.wide ? (i % 2 ? s.edge : s.W - s.edge - sizes[i].w) : s.edge);
  const gapTo = (i: number, x: number, y: number, deep: number) => {
    const { w, h } = sizes[i], top = (FACTS_AT[i] - deep) * s.H, left = factLeft(i);
    return Math.hypot(Math.max(left - x, x - left - w, 0), Math.max(top - y, y - top - h, 0));
  };
  /** A cube that comes near a figure thins out, so the figure always reads. */
  const clear = (x: number, y: number, size: number, deep: number) =>
    mix(0.12, 1, sizes.reduce((n, _, i) => Math.min(n, smooth(part(gapTo(i, x, y, deep), size * 0.55, size * 1.7))), 1));
  /** Ice in front of the coffee line stays clear enough to read through. */
  const veil = (x: number, y: number, size: number) => {
    let n = 1;
    for (const p of places) {
      const top = p.y + sink, dx = Math.max(p.x - x, x - p.x - p.w, 0), dy = Math.max(top + p.h * 0.15 - y, y - top - p.h * 0.85, 0);
      n = Math.min(n, part(Math.hypot(dx, dy), size * 0.6, size * 1.3));
    }
    return mix(s.look.day ? 0.5 : 0.3, 1, smooth(n));
  };
  const scaleOf = (wide: number) => (s.wide ? s.unit * wide : Math.min(s.unit, s.H * 0.5));
  const heightOf = (c: Drifting, i: number, k: number) => 0.5 + ((s.wide ? DEPTHS_WIDE[i] : c.row) - 0.5 - k) * c.rate;

  return {
    figures,
    layout() {
      const { W, H, edge, nav } = s;
      const range = document.createRange();
      sizes = facts.map((el) => {
        const figure = el.children[0] as HTMLElement;
        fitLine(figure, W - 2 * edge);
        let w = 0;
        for (const c of el.children) {
          range.selectNodeContents(c);
          for (const r of range.getClientRects()) if (r.width > 2) w = Math.max(w, r.width);
        }
        return { w, h: el.offsetHeight };
      });
      textSize = parseFloat(getComputedStyle(words[0]).fontSize);
      const top = (H + nav - lineBox.offsetHeight) / 2;
      places = words.map((e) => ({ x: edge + e.offsetLeft, y: top + e.offsetTop, w: e.offsetWidth, h: e.offsetHeight }));

      /* Ice rises straight up, so every cube is given a column of its own before it sets off: the one that keeps it clear of
         the figures it will pass and of the cubes beside it. It never has to dodge sideways. */
      const lanes: { c: Drifting; i: number; S: number; X: number }[] = [];
      cubes.forEach((c, i) => {
        const S = c.s * scaleOf(1.15), seen: [number, number][] = [];
        for (let k = 0; k <= DEPTH - FILL; k += 0.06) {
          const y = heightOf(c, i, k) * H;
          if (y > -S && y < H + S) seen.push([k, y]);
        }
        let best = { cost: Infinity, x: 0 };
        for (let x = s.wide ? 0.02 : 0; x <= (s.wide ? 0.98 : 1.1); x += 0.02) {
          const X = x * W;
          let cost = Math.abs(x - c.x) * 0.25;
          for (const [k, y] of seen) {
            for (let j = 0; j < sizes.length; j++) cost += 1.2 * (1 - part(gapTo(j, X, y, k), S * 0.6, S * 1.8));
            for (const o of lanes) cost += 1.1 * (1 - part(Math.hypot(o.X - X, heightOf(o.c, o.i, k) * H - y), (S + o.S) * 0.55, (S + o.S) * 1.25));
          }
          if (cost < best.cost) best = { cost, x };
        }
        c.column = best.x;
        lanes.push({ c, i, S, X: best.x * W });
      });
    },
    step(dt: number) {
      const { u, H, still } = s;
      const inside = u > Z.coffee[0] && u < Z.coffee[1];
      if ((u > 5 && u < Z.coffee[1]) || liquid.homeward || (u > 3.5 && u <= 5 && liquid.amount > 0.02)) {
        if (liquid.step(dt, pile.ready())) {
          for (const c of cubes) c.k = depth(liquid.amount);
          for (const c of front) c.k = early(liquid.amount);
        } else {
          for (const c of cubes) c.k += (depth(liquid.amount) - c.k) * follow(dt, c.ease);
          for (const c of front) c.k += (early(liquid.amount) - c.k) * follow(dt, c.ease);
        }
      }
      // Springs written for 60 frames a second, stretched to the time that really passed.
      const n = dt * 60;
      for (const c of cubes) {
        c.vpush = (c.vpush - c.push * 0.03 * n) * 0.9 ** n;
        c.push += c.vpush * n;
      }
      /* Ice floats, so it keeps rising when the scroll stops. One that leaves through the top while its own place is still on
         the screen comes back in from below, so a page left alone never runs out of ice. Further
         down it stays gone: there the figures have the room. */
      const calm = depth(liquid.amount) < 1.1;
      for (const c of [...cubes, ...front]) {
        if (!inside || still) {
          c.up = 0;
          continue;
        }
        if (c.y0 === null || liquid.top > -0.4) continue;
        const m = c.S * 1.6;
        if (c.y0 < H * 1.25 && c.y0 - c.up > -m) c.up += dt * H * (0.026 + 0.03 * c.rate);
        if (calm && c.y0 - c.up <= -m && c.y0 > -m) c.up -= H + m * 2;
      }
    },
    /** A finger or mouse pushes the ice it touches. */
    poke(x: number, y: number) {
      if (s.still || s.u < Z.coffee[0] || s.u > Z.coffee[1]) return;
      for (const c of cubes) {
        const d = Math.hypot(c.X - x, c.Y - y) || 1, r = c.S * 1.2;
        if (d < r) c.vpush += (1 - d / r) * 0.12;
      }
    },
    look(): LiquidLook {
      const deep = liquid.here(), k = SHADE, end = (i: number) => FACTS_AT[i] + sizes[i].h / s.H;
      return {
        top: liquid.top,
        depth: mix(deep, depth(liquid.amount), 0.5),
        surface: clamp((liquid.top + 0.45) / 0.25),
        heights: liquid.heights,
        // Halfway between the things you read, so each has a shade of its own.
        shades: [(FACTS_AT[0] - 0.12) * k, ((end(0) + FACTS_AT[1]) / 2) * k, (end(1) + 0.02) * k, (end(1) + 0.3) * k],
      };
    },
    /** The ice, the near side of the drink and the bubbles. The drink itself is drawn by the shader. */
    draw() {
      const { mid: c, front: fc, W, H, V, u, time, look } = s, deep = liquid.here(), top = liquid.top, fade = 1 - part(u, 7.72, 7.98), surface = top > -0.45;
      if (!s.deep) {
        const mean = look.brew[0].map((v, i) => Math.round(((v + look.brew[1][i]) / 2) * 255)).join();
        c.fillStyle = `rgb(${mean})`;
        c.fillRect(0, top * H, W, V * 9);
      }
      const size = scaleOf(1.15);
      cubes.forEach((q, i) => {
        q.S = q.s * size;
        q.X = q.column * W + Math.sin(time * 0.45 + q.b) * q.S * 0.05;
        q.y0 = heightOf(q, i, q.k) * H;
        q.Y = q.y0 - q.up + q.push + Math.sin(time * 0.9 + q.a) * 6;
        if (surface) q.Y = Math.max(q.Y, liquid.level(clamp(q.X / W)) * H + q.S * 0.7);
        if (q.Y > -q.S * 2 && q.Y < V + q.S * 2) drawCube(c, q.X, q.Y, q.S, q.a + time * 0.12 + q.k * 0.35 * (q.rate - 0.4), q.b + time * 0.09 + deep * 0.5, fade * clear(q.X, q.Y, q.S, deep));
      });
      pile.draw(c);
      const amount = poured(u), floating = amount > 0.45 && amount < 2.3;
      if (show(fc.canvas, floating)) {
        wipe(s, fc);
        const near = scaleOf(1.1);
        for (const q of front) {
          q.S = q.s * near;
          q.X = (s.wide ? q.wideX : q.x) * W + Math.sin(time * 0.5 + q.a) * q.S * 0.06;
          q.y0 = (s.wide ? q.wideY : q.y) * H + (1.2 - q.k) * q.rate * H;
          q.Y = Math.max(q.y0 - q.up + Math.sin(time * 0.8 + q.a) * q.S * 0.05, liquid.level(clamp(q.X / W)) * H + q.S * 0.75);
          if (q.Y > -q.S * 2 && q.Y < V + q.S * 2) drawCube(fc, q.X, q.Y, q.S, q.a + time * 0.1 + q.k * 0.9, q.b + time * 0.07 + q.k * 0.5, clear(q.X, q.Y, q.S, deep) * veil(q.X, q.Y, q.S), "smooth");
        }
      }
      if (surface && top < 1.2) {
        // The near side of the drink, in front of the ice.
        const y0 = top * H, g = c.createLinearGradient(0, y0 - H * 0.05, 0, y0 + H * 0.26);
        g.addColorStop(0, `rgba(${look.coffeeEdge},.62)`);
        g.addColorStop(0.55, `rgba(${look.coffeeEdge},.42)`);
        g.addColorStop(1, `rgba(${look.coffeeEdge},0)`);
        c.beginPath();
        for (let i = 0; i <= 60; i++) c.lineTo((i / 60) * W, liquid.level(i / 60) * H);
        c.lineWidth = 2;
        c.strokeStyle = rgba("#fff8e6", 0.8 * look.milk);
        c.stroke();
        c.lineTo(W, V + 9);
        c.lineTo(0, V + 9);
        c.closePath();
        c.fillStyle = g;
        c.fill();
      }
      c.lineWidth = 1.4;
      c.strokeStyle = `rgba(255,240,214,${0.7 * fade})`;
      for (const b of bubbles) {
        const y = ((((b.y - time * b.v * 1.9 - deep * (0.55 + b.v * 6)) % 1) + 1) % 1) * H * 1.1, x = b.x * W + Math.sin(time + b.y * 20) * 5;
        // They shrink away behind the figures, and never show above the surface.
        const size = FACTS_AT.reduce((n, at, i) => {
          const d = y / H - at + deep, tall = sizes[i].h / H;
          return Math.min(n, Math.max(part(-d, 0.01, 0.05), part(d, tall - 0.02, tall + 0.03)));
        }, 1) * (surface ? part(y / H - liquid.level(clamp(x / W)), 0, 0.05) : 1);
        if (size <= 0) continue;
        c.beginPath();
        c.arc(x, y, b.r * size, 0, 7);
        c.stroke();
      }
    },
    /** The headline comes up inside the drink, slows as it lands, never quite stops, and scrolls away ahead of the first fact. */
    drawLine(on: boolean) {
      const { H, u, time, wide, still } = s, q = poured(u);
      if (!show(line, on && q > 0.45 && q < 2.15)) return;
      const d = 1.2 - q, row = wide ? [0, 0, 0, 1, 1] : [0, 0, 1, 1, 2];
      sink = d * 0.95 * H;
      lineBox.style.transform = `translateY(${sink.toFixed(1)}px) translateY(-50%)`;
      lineBox.style.opacity = String(smooth(part(q, 0.5, 0.85)) * smooth(part(-liquid.top, -0.35, 0.1)));
      words.forEach((e, i) => {
        // The lines come up with a gap between them that closes as they settle.
        const spread = d > 0 ? d * d * 0.6 * row[i] : 0;
        e.style.opacity = String(smooth(part(H - places[i].y - places[i].h - (sink + Math.max(0, spread) * H), -H * 0.015, H * 0.05)));
        const [pace, start, tilt] = BOB[i], t = time * pace + start;
        const x = textSize * (0.075 * Math.sin(t * 0.63 + i * 2) + 0.02 * Math.sin(t * 1.3 + i)), y = textSize * (0.13 * Math.sin(t) + 0.04 * Math.sin(t * 1.7 + i));
        e.style.transform = still ? "" : `translate(${x.toFixed(2)}px,${(spread * H + y).toFixed(2)}px) rotate(${(tilt * Math.sin(t * 0.8 + 1.1)).toFixed(3)}deg)`;
      });
    },
    drawFacts(backwards: boolean) {
      const { u, H, still } = s;
      if (!show(section, u > Z.coffee[0] && u < Z.coffee[1])) return;
      const deep = liquid.here();
      facts.forEach((el, i) => {
        const y = FACTS_AT[i] - deep;
        if (!show(el, y > -sizes[i].h / H && y < 1.05)) return;
        const seen = risen(s, y * H, sizes[i].h), lag = Math.max(-0.02, y - 0.36) * H;
        figures[i].show(seen, backwards);
        el.style.opacity = String(seen);
        el.style.transform = `translateY(${y * H}px)`;
        [...el.children].forEach((c, j) => ((c as HTMLElement).style.transform = still ? "" : `translateY(${(lag * [0, 0.04, 0.08][Math.min(j, 2)]).toFixed(1)}px)`));
      });
    },
  };
}
export type CoffeeScene = ReturnType<typeof createCoffee>;
