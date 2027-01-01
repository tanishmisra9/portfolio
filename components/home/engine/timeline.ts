import { clamp, mix } from "./math.ts";

/**
 * Where everything happens. Pure numbers, no DOM, so `npm run check:home` can test the order of the scenes.
 *
 * Two clocks: `r` is scroll, in screens from the top of the page. `u` is scene time: the scenes below are written in it, and
 * `plan()` says how much scroll each stretch of it takes. `toU` and `toR` convert.
 */
export const Z = {
  lean: [3.65, 4.35],
  coffee: [6, 8],
  stream: [9.7, 10.6],
  /** The dashboard comes up over the candle, which sets behind it. */
  dash: [9.72, 10.52],
  grid: [11.55, 12.2],
  /** The green page deepens into the ground of the keyboard, which comes up out of it. */
  fall: [12.3, 13.05],
  keyIn: [12.35, 13.05],
  drop: [15.32, 15.8],
  rise: [19.7, 20.44],
  contact: [20.14, 20.48],
  end: 20.5,
} as const;

/** The name has left. */
export const HEAD = 0.86;
/** How much scroll the wall of "really" takes. */
export const WALL = 1 + HEAD - 0.55;

/** The F1 part runs on `f`: scroll with the wall taken out. Each move starts where the one before it ends, or the scroll does nothing in between. */
export const F = { zoom: [0.96, 2.55], enter: [2.2, 3.15], go: [3.8, 4.7], up: [4.98, 5.95] } as const;
export const toF = (r: number) => r - clamp(r - 0.55, 0, WALL);
/** How far the wall itself has come. */
export const wallAt = (r: number) =>
  r < HEAD ? Math.min(r, 0.55) : r < 0.55 + WALL ? 0.55 + ((r - HEAD) * 2.14) / (WALL + 0.55 - HEAD) : r + 2.14 - WALL;

/** Once the last of Telogify is there, with its link, it scrolls on for this many screens before the ice comes. */
export const PAUSE = 0.35;

/** How it works, on the lap (scenes/lap.ts), in screens from where Telogify's name has gone: when its first line comes, from one line to
 *  the next, how long each stays, and when what people said comes up after it. */
export const STORY_AT = { first: -0.4, step: 0.74, stay: 0.6, lines: 4, room: 0.14, length: 2.95 } as const;

/** The coffee, in screens: the first `FILL` of it brings the surface up the page, after that it is how deep you are. */
export const DEPTH = 3.3;
export const FILL = 0.9;
export const poured = (u: number) => clamp((u - Z.coffee[0]) / (Z.coffee[1] - Z.coffee[0])) * DEPTH;
const uAt = (deep: number) => Z.coffee[0] + ((Z.coffee[1] - Z.coffee[0]) * (deep + FILL)) / DEPTH;
/** How deep you are when each of the two facts is in the middle. */
const FACT_RESTS = [0.98, 1.64];
export const depth = (q: number) => (q < 1 ? q * (1 - FILL) : q - FILL);

/** Screens of scroll to one screen of coffee, `deep` down. It hardly slows for the headline and each fact: at 1.2 and up to
 *  1.7 the words moved at little more than half the speed of the scroll, and the page felt stuck. */
const pace = (deep: number) => 1 + [0.3, ...FACT_RESTS].reduce((n, d) => n + 0.16 * Math.exp(-(((deep - d) / 0.2) ** 2)), 0);
/** From where the headline lands to the bottom of the coffee, in steps too small to feel. */
const DIVE_FROM = 0.12, DIVE_STEP = (DEPTH - FILL - DIVE_FROM) / 60;

/** One entry per kind of key on the keyboard. */
export type Hold = "wall" | "candle" | "toyota" | "grid" | "payoff" | "keys" | "index";

/** Lengths that depend on the content, in screens. Measured on every layout. */
export interface Measured {
  /** How far the rest of Telogify scrolls: how it works, then what people said. */
  season: number;
  /** Where each thing people said is read, in the same screens. */
  quotes: number[];
  /** Projects and "How I got here", together. */
  index: number;
  /** Where each sheet starts inside the index. */
  sheets: Record<SheetId, number>;
  /** The last move of the story, in screens: from its last moment to where the photos begin to come up. 0: there is none. */
  shot: number;
  /** How far the photo wall travels. */
  photos: number;
  /** Groups of skills. */
  kinds: number;
}
export type SheetId = "projects" | "journey";
export type StopId = "top" | "f1" | "telogify" | "coffee" | "candle" | "toyota" | "skills" | SheetId | "photos" | "contact";

export interface Timeline {
  toU(r: number): number;
  toR(u: number): number;
  /** Where each hold (an object that stays while its text plays) starts and ends in the scroll. */
  hold: Record<Hold, readonly [number, number]>;
  /** The coffee line, in the scroll. */
  coffeeLine: number;
  index: { from: number; full: number; end: number };
  season: number;
  shot: number;
  photos: number;
  /** Where a link to a section lands. */
  stop: Record<StopId, number>;
  /** Moments worth resting at: reduced motion shows only these, and the guided scroll settles back to them. */
  rests: number[];
  /** [from, to]: stretches between two sections, carried on by the guided scroll. */
  zones: (readonly [number, number])[];
  zonesUp: (readonly [number, number])[];
  /** Total scroll, in screens. */
  length: number;
  /** The same moments in every layout, in order: used to keep the reader's place when the window changes. */
  marks: number[];
  /** When group `i` of the keyboard lights up. */
  kindAt(i: number): number;
}

type Step = readonly [u: number, screens: number, hold?: Hold];

export function buildTimeline(m: Measured): Timeline {
  // With nothing in it, a part of the page takes no scroll.
  const keys = m.kinds ? 1.75 : 0.02, sheets = Math.max(1.1, m.index);
  const steps: Step[] = [
    [0.55, 0.55], [0.56, WALL + 0.01, "wall"], [2, 1.44], [2, 3.6], [3.65, 0.35 + m.season + PAUSE], [4.2, 0.5],
    // By now the page is full. The last cubes land above its top edge, where nobody sees them, so they take hardly any scroll.
    [4.35, 0.03],
    // Straight to where the surface reaches the page: below it, scroll would do nothing.
    [Z.coffee[0] + 0.231 / DEPTH, 0.02], [uAt(DIVE_FROM), 0.65],
    // The page slows down a little around each fact, or a flick goes past both.
    ...Array.from({ length: 60 }, (_, i): Step => [uAt(DIVE_FROM + (i + 1) * DIVE_STEP), pace(DIVE_FROM + (i + 0.5) * DIVE_STEP) * DIVE_STEP]), [8.2, 1.95, "candle"], [9.7, 0.05], [10.6, 0.8], [10.8, 0.2],
    [10.85, 1.15, "toyota"], [11.55, 0.02], [12.2, 0.7], [12.28, 1.5, "grid"], [12.29, 2.05, "payoff"], [13.05, 0.9], [13.2, keys, "keys"], [15.3, 0.02],
    [15.8, 0.6], [16, sheets - 0.22, "index"], [17.9, 0.02], [18.3, 0.62], [19.7, m.photos], [Z.end, 0.8],
  ];
  const map: [r: number, u: number][] = [[0, 0]];
  const hold = {} as Record<Hold, readonly [number, number]>;
  let r = 0;
  for (const [u, screens, name] of steps) {
    if (name) hold[name] = [r, r + screens];
    r += screens;
    map.push([r, u]);
  }
  const convert = (v: number, from: 0 | 1, to: 0 | 1) => {
    let i = 0;
    while (i < map.length - 2 && map[i + 1][from] <= v) i++;
    const a = map[i], b = map[i + 1];
    return a[to] + (b[from] > a[from] ? (v - a[from]) / (b[from] - a[from]) : 1) * (b[to] - a[to]);
  };
  const toU = (v: number) => convert(v, 0, 1);
  const toR = (v: number) => convert(v, 1, 0);

  const from = hold.keys[1] - 0.02;
  const index = { from, full: from + 1, end: from + sheets };
  const deep = (q: number) => toR(uAt(q));
  const coffeeLine = toR(Z.coffee[0] + ((Z.coffee[1] - Z.coffee[0]) * 1.17) / DEPTH);
  const kinds = Math.max(1, m.kinds);
  const kindAt = (i: number) => mix(hold.keys[0] + 0.12, hold.keys[1] - 0.12, i / kinds);
  const footer = toR(Z.end);
  const stop: Timeline["stop"] = {
    top: 0,
    f1: 3.36 + WALL,
    telogify: 4.98 + WALL,
    coffee: coffeeLine,
    candle: hold.candle[0] + 0.8,
    toyota: hold.toyota[0] + 0.7,
    skills: hold.keys[0] + (m.kinds ? 0.4 : 0),
    projects: index.full + m.sheets.projects,
    journey: index.full + m.sheets.journey,
    photos: index.end + 1,
    contact: footer,
  };
  const photoStops = Math.max(1, Math.ceil(m.photos / 0.6));
  const rests = [
    0, HEAD + 0.2, 0.55 + WALL * 0.6, 1.02 + WALL, stop.f1, stop.telogify,
    ...[...Array.from({ length: STORY_AT.lines }, (_, i) => STORY_AT.first + i * STORY_AT.step + (i && STORY_AT.room) + 0.42), ...m.quotes.map((v) => Math.min(v, m.season)), m.season].map((v) => F.up[1] + WALL + v),
    coffeeLine, deep(FACT_RESTS[0] - 0.1), deep(FACT_RESTS[1] - 0.04), stop.candle, hold.candle[0] + 1.65, stop.toyota, hold.grid[0] + 0.75, hold.payoff[0] + 1.3,
    ...Array.from({ length: m.kinds }, (_, i) => kindAt(i + 0.5) + (i || kinds === 1 ? 0 : 0.12)),
    index.full, index.end,
    ...Array.from({ length: photoStops + 1 }, (_, i) => index.end + 1 + (m.photos * i) / photoStops),
    footer,
  ];
  const zones = [
    [0.12, HEAD + 0.15],
    [1.12 + WALL, 3.12 + WALL],
    [F.go[0] + WALL + 0.06, F.go[1] + WALL + 0.06],
    [F.up[0] + WALL + 0.03, F.up[1] + WALL + STORY_AT.first + STORY_AT.stay],
    [toR(Z.lean[0]) + 0.2, coffeeLine],
    [deep(DEPTH - FILL - 0.25), hold.candle[0] + 0.42],
    [hold.candle[1] + 0.03, hold.toyota[0] + 0.08],
    // Where its paragraph has arrived.
    [hold.toyota[1] + 0.05, hold.grid[0] + 0.72],
    ...(m.kinds ? ([[hold.payoff[1] + 0.03, hold.keys[0] + 0.38], [hold.keys[1] + 0.03, index.full]] as const) : ([[hold.payoff[1] + 0.03, index.full]] as const)),
    // The move at the end of the story is all the reader's own.
    ...(m.shot ? [] : ([[index.end + 0.3, index.end + 1]] as const)),
    [toR(Z.rise[0]) + 0.02, toR(Z.contact[1])],
  ] as const;
  const readable = rests.filter((v) => v < 0.3 || v > 1 + WALL).sort((a, b) => a - b);
  const before = (v: number) => readable.filter((x) => x <= v + 0.03).pop() ?? 0;
  const zonesUp = [[0, 0.96 + WALL] as const, ...zones.slice(1).map(([a, b]) => [before(a), b] as const)];

  const marks = [...map.map(([v]) => v), index.full, stop.journey, index.end].sort((a, b) => a - b);

  return { toU, toR, marks, hold, coffeeLine, index, season: m.season, shot: m.shot, photos: m.photos, stop, rests, zones: [...zones], zonesUp, length: r, kindAt };
}

/** Where a reader who was at `r` in one layout is in another. */
export function samePlace(r: number, before: number[], after: number[]): number {
  let i = 0;
  while (i < before.length - 2 && before[i + 1] <= r) i++;
  const a = before[i], b = before[i + 1];
  return mix(after[i], after[i + 1], b > a ? clamp((r - a) / (b - a)) : 0);
}
