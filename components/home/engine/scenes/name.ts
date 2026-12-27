import { clamp, mix, part, seeded, smooth } from "../math";
import { LETTER_GAP, LETTERS, NAME } from "../letters";
import { HEAD } from "../timeline";
import { show, type Stage } from "../stage";

/** Letters are kept in the units of a 200px font: outlines are 1000 to the em. */
const EM = 0.2;
/** How long the letters hold still between two steps, in seconds. */
const HOLD = 2.6;

interface Letter {
  char: string;
  row: 0 | 1;
  x: number;
  /** Width on the page, and size at 200px. */
  w: number;
  w0: number;
  h0: number;
  /** Stretch across. */
  kx: number;
  /** Length of the letter as a share of the page, on a spring. */
  len: number;
  v: number;
  /** The length it is on its way to. */
  to: number;
}

/**
 * TANISH hangs from the top, MISRA stands on the bottom: solid type, never liquid. The letters hold still, then step to new
 * lengths together, and reach toward your finger. On scroll they grow until the two names meet, and then draw back to where
 * they came from, letter by letter.
 */
export function createName(s: Stage) {
  const hero = s.el("hero"), text = s.el("hero-text"), drawn = s.el("name");
  const paths = new Map(Object.entries(LETTERS).map(([c, l]) => [c, new Path2D(l.d)]));
  const letters: Letter[] = NAME.flatMap((word, row) =>
    [...word].map((char) => ({ char, row: row as 0 | 1, x: 0, w: 0, w0: LETTERS[char].w * EM, h0: LETTERS[char].h * EM, kx: 1, len: 0, v: 0, to: 0 })),
  );
  let top = 0, rooms: [number, number] = [1, 1], started = false;
  let beats = letters.map(() => 0);

  const rest = () => (s.wide ? 0.25 : 0.3);
  const reach = (o: Letter, i: number) => {
    const held = rest() + (Math.round(seeded(beats[i] * 11 + i + 3) * 4) / 4 - 0.5) * 0.13;
    if (!s.pointer) return held;
    // They follow a finger or mouse on their own half, and stop short of the subtitle.
    const d = (s.pointer.x - o.x - o.w / 2) / s.W, y = (o.row ? s.H - s.pointer.y : s.pointer.y) / s.H;
    return mix(held, clamp(y, 0.13, 0.47), Math.exp(-d * d * 20) * (1 - smooth(part(y, 0.48, 0.62))));
  };
  const lengthOf = (o: Letter) => o.len * (s.H - s.nav) * 1.03 - (o.row ? 0 : 22);
  /** They never reach the lines between them: the last stretch gets shorter and shorter. */
  const short = (l: number, row: 0 | 1) => {
    const room = rooms[row], from = room * 0.88;
    return l < from ? l : room - (room - from) * Math.exp((from - l) / (room - from));
  };

  return {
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
      // The step runs through the letters from left to right.
      beats = letters.map((o) => Math.floor((s.time - (o.x / s.W) * 0.35) / HOLD));
      letters.forEach((o, i) => {
        const to = (o.to = s.still ? rest() : reach(o, i));
        if (s.still) {
          o.len = to;
          return;
        }
        // Firm: it arrives and stops, without swinging past.
        const w = 11, gone = Math.exp(-w * dt), off = o.len - to, push = (o.v + w * off) * dt;
        o.len = to + (off + push) * gone;
        o.v = (o.v - w * push) * gone;
      });
    },
    /** A click knocks the letter under it back. */
    poke(x: number, y: number) {
      if (s.still || s.r > HEAD) return;
      const o = letters.find((l) => l.row === (y > s.H / 2 ? 1 : 0) && x >= l.x && x <= l.x + l.w);
      if (o) o.v = -4.5;
    },
    draw() {
      const { r, W, H, wide } = s;
      const on = show(hero, r < 0.7);
      if (on) hero.style.opacity = String(1 - smooth(part(r, 0.05, 0.15)));
      if (r >= HEAD) return;
      const bottom = H * 0.975, full = bottom - top, c = s.back;
      c.save();
      // The names draw back behind these two lines.
      c.beginPath();
      c.rect(0, top, W, full);
      c.clip();
      c.fillStyle = s.look.ink;
      for (const o of letters) {
        // Every letter grows toward the other name until the two just touch, along one slow wave. Knocked back, it lets go.
        const meet = full * ((wide ? 0.512 : 0.5) + (o.row ? -1 : 1) * (wide ? 0.03 : 0.02) * Math.sin((o.x / W) * 5.2 + 0.6) + Math.min(0, o.len - Math.min(rest(), o.to) + 0.07));
        const grown = mix(short(lengthOf(o), o.row), meet, smooth(part(r, 0.02, 0.38)));
        // Then back out, TANISH from the left, MISRA from the right, the last one just as the wall begins: no idle scroll.
        const turn = o.x / W, late = (o.row ? 1 - turn : turn) * 0.2, gone = grown * part(r, 0.34 + late, HEAD - 0.2 + late) ** 1.5;
        if (gone >= grown) continue;
        c.save();
        c.translate(o.x, o.row ? bottom - grown + gone : top - gone);
        c.scale(o.kx * EM, (grown / o.h0) * EM);
        c.fill(paths.get(o.char)!);
        c.restore();
      }
      c.restore();
    },
  };
}
export type NameScene = ReturnType<typeof createName>;
