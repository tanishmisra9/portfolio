import { clamp, easeInOut, easeOut, hex, mix, mixRgb, part, rgba, seeded, setOff, smooth } from "../math";
import { createLines } from "../reveal";
import { box, fitLine, topIn, type Ctx, type Stage } from "../stage";
import { Z } from "../timeline";

const LANES = [-0.62, 0.62];

/** When the test that comes out wrong fails, and when it passes. The sound uses the same moments. */
export const RETRY = { fails: 0.26, passes: 0.72 };
export const wallTime = (s: Stage) => part(s.r, s.tl.hold.grid[0] - 0.25, s.tl.hold.grid[1] - 0.15);
/** Seconds into the three steps the screen repeats. */
export const loop = (s: Stage) => (s.still ? 0.8 : (s.time * 0.34) % 3);

/**
 * The car screen that does what a sentence says, by itself. Then it is one of a whole wall of tests: each comes out right,
 * one comes out wrong and is tried again. The tile that passes opens into a page of its own: what all of it saves.
 */
/** The time a test script takes, on its way from 3 hours to 25 seconds: the same share less for each bit of scroll. */
const counted = (k: number) => {
  const t = 10800 * (25 / 10800) ** k, [n, unit] = t >= 3600 ? [t / 3600, "hour"] : t >= 60 ? [t / 60, "minute"] : [t, "second"], whole = Math.round(n);
  return `${whole} ${unit}${whole === 1 ? "" : "s"}.`;
};

export function createToyota(s: Stage, ground: (u: number) => string, steps: readonly string[]) {
  const first = createLines(s, s.el("toyota")), second = createLines(s, s.el("retry")), third = createLines(s, s.el("payoff")), names = [s.el("toyota-name"), s.el("retry-name")];
  const saved = s.el("saved");
  /** How far down the shade behind the words reaches on a phone. */
  let shade = 0.42;
  /** Where the tick comes to rest, over the figures. */
  const tick = { x: 0, y: 0, size: 0 };

  /** When the figures arrive and go. The green page goes with them. */
  const payoff = () => [s.tl.hold.payoff[0], s.tl.hold.payoff[1] - 0.3] as const;
  /** The tile that passed, on its way to covering the page: 0 to 1 of the way, and where it is. */
  const page = { open: 0, x: 0, y: 0, w: 0, h: 0 };
  /** The tile it opens out of. */
  const from = { x: 0, y: 0, h: 1, round: 0 };
  const grow = (x: number, y: number, w: number, h: number, round: number) => {
    const { r, W, V, still } = s, [start] = s.tl.hold.grid, k = still ? (r > start + 1.7 ? 1 : 0) : easeInOut(part(r, start + 0.98, start + 1.7));
    // The same share larger for each bit of scroll, or it would seem to jump at you at the start.
    const full = W / w, q = (full ** k - 1) / (full - 1);
    Object.assign(from, { x, y, h, round });
    Object.assign(page, { open: q, x: (x - w / 2) * (1 - q), y: (y - h / 2) * (1 - q), w: mix(w, W, q), h: mix(h, V, q) });
  };
  /** How far the green has deepened into the ground of the keyboard, which comes up out of it once the words are leaving. */
  const deepened = () => (s.still ? (s.r > s.tl.hold.payoff[1] ? 1 : 0) : smooth(part(s.r, s.tl.hold.payoff[1] + 0.2, s.tl.hold.keys[0] - 0.12)));

  const width = () => (s.wide ? Math.min(s.W * 0.37, s.H * 0.72) : Math.min(s.W * 0.88, s.H * 0.72));
  const height = () => width() * 0.6;
  const centerX = () => (s.wide ? s.W * 0.95 - width() / 2 - 9 : s.W / 2);
  const centerY = () => s.H * (s.wide ? 0.62 : 0.72);
  /** Where the road ends. The dashboard is seen from the same place. */
  const horizon = () => s.H * (s.wide ? 0.29 : 0.45);

  /** How far down the dashboard has to go to be out of view. */
  const sunk = () => s.V - centerY() + height() * (s.wide ? 0.16 : 0.2) + s.H * 0.1;

  const road = (alpha: number, middle: number) => {
    if (alpha <= 0) return;
    const { back: c, W, H, V, u, time, look } = s, far = horizon(), ground = H - far, yAt = (z: number) => far + (ground * 0.72) / z;
    if (look.headlights) {
      const g = c.createLinearGradient(0, far - H * 0.1, 0, far + H * 0.12);
      g.addColorStop(0, "rgba(255,190,110,0)");
      g.addColorStop(0.45, `rgba(255,190,110,${0.16 * alpha})`);
      g.addColorStop(1, "rgba(255,190,110,0)");
      c.fillStyle = g;
      c.fillRect(0, far - H * 0.1, W, H * 0.22);
      c.save();
      c.beginPath();
      c.rect(0, far, W, V - far);
      c.clip();
      for (const side of [-1, 1]) {
        c.save();
        c.translate(middle + side * W * 0.23, H * 0.86);
        c.transform(1, 0, -side * 0.12, 1, 0, 0);
        c.scale(W * 0.4, ground * 0.82);
        const q = c.createRadialGradient(0, 0, 0, 0, 0, 1);
        q.addColorStop(0, `rgba(255,226,176,${0.34 * alpha})`);
        q.addColorStop(0.45, `rgba(255,214,156,${0.17 * alpha})`);
        q.addColorStop(1, "rgba(255,205,140,0)");
        c.fillStyle = q;
        c.fillRect(-1, -1, 2, 2);
        c.restore();
      }
      c.restore();
    }
    // The road itself, a shade off the land, to the same point as its lines.
    const bed = c.createLinearGradient(0, far, 0, far + ground * 0.5);
    bed.addColorStop(0, `rgba(${look.lane},0)`);
    bed.addColorStop(1, `rgba(${look.lane},${(look.day ? 0.2 : 0.07) * alpha})`);
    c.fillStyle = bed;
    c.beginPath();
    c.moveTo(middle, far);
    c.lineTo(middle + W * 1.4, far + ground * 1.4);
    c.lineTo(middle - W * 1.4, far + ground * 1.4);
    c.fill();
    const y0 = yAt(9), color = (a: number) => `rgba(${look.lane},${a * alpha})`;
    const stripe = (X: number, w: number, ya: number, yb: number) => {
      const za = (ground * 0.72) / (ya - far), zb = (ground * 0.72) / (yb - far);
      c.beginPath();
      c.moveTo(middle + ((X - w) * W) / za, ya);
      c.lineTo(middle + ((X + w) * W) / za, ya);
      c.lineTo(middle + ((X + w) * W) / zb, yb);
      c.lineTo(middle + ((X - w) * W) / zb, yb);
      c.fill();
    };
    const g = c.createLinearGradient(0, y0, 0, y0 + ground * 0.1);
    g.addColorStop(0, color(0));
    g.addColorStop(1, color(0.95));
    c.fillStyle = g;
    for (const X of LANES) stripe(X, 0.022, y0, V * 1.02);
    for (let n = 0; n < 13; n++) {
      const d = (n / 13 + time * 0.16 + u * 1.1) % 1, z = mix(9, 0.62, d), y = yAt(z), a = 0.95 * Math.min(1, d * 7) * part(y, y0, y0 + ground * 0.1);
      if (a < 0.02) continue;
      c.fillStyle = color(a);
      stripe(0, 0.022, yAt(z + 0.3), y);
    }
  };

  /** The dashboard the screen stands on. `gone`: how far it has sunk out of view. */
  const dash = (gone: number) => {
    if (gone >= 1) return;
    const { back: c, W, H, V, wide, look } = s, [edge, top, foot, strip] = look.dash, w = width(), h = height(), x = centerX(), y = centerY(), lip = y - h * (wide ? 0.16 : 0.2);
    /** One line across it, `d` below its far edge. Lines further down bow less, as they are nearer the eye. */
    const line = (d: number) => {
      const bow = H * 0.05 * (1 - d / (V - lip));
      c.moveTo(-9, lip + d + bow * 1.5);
      c.bezierCurveTo(W * 0.3, lip + d - bow * 0.4, x - w * 0.6, lip + d - bow, x, lip + d - bow);
      c.bezierCurveTo(x + w * 0.5, lip + d - bow, W, lip + d - bow * 0.4, W + 9, lip + d);
    };
    c.save();
    c.translate(0, gone * sunk());
    const g = c.createLinearGradient(0, lip - H * 0.05, 0, V);
    g.addColorStop(0, top);
    g.addColorStop(0.75, foot);
    c.beginPath();
    line(0);
    c.lineTo(W + 9, V + 9);
    c.lineTo(-9, V + 9);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    // What comes in through the windshield falls on its far edge.
    c.beginPath();
    line(0);
    c.lineWidth = 2;
    c.strokeStyle = edge;
    c.stroke();
    // A seam, and under it the strip of light every new car has.
    const seam = h * 0.62;
    c.beginPath();
    line(seam);
    c.lineWidth = 7;
    c.strokeStyle = rgba(foot, 0.9);
    c.stroke();
    c.beginPath();
    line(seam + 3);
    c.lineWidth = 2;
    c.strokeStyle = rgba(strip, look.day ? 0.9 : 0.75);
    c.stroke();
    // The screen's light on the leather, and its own shadow under it.
    c.save();
    c.beginPath();
    line(0);
    c.lineTo(W + 9, V + 9);
    c.lineTo(-9, V + 9);
    c.clip();
    for (const [dy, size, color] of [[0, 1.05, look.day ? "255,255,255" : "120,150,230"], [h * 0.52, 0.62, "0,0,0"]] as const) {
      c.save();
      c.translate(x, y + dy);
      c.scale(w * size, h * (dy ? 0.2 : 1.05));
      const q = c.createRadialGradient(0, 0, 0.3, 0, 0, 1);
      q.addColorStop(0, `rgba(${color},${dy ? (look.day ? 0.4 : 0.8) : look.day ? 0.35 : 0.2})`);
      q.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = q;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
    c.restore();
    c.restore();
  };

  /** Finished: a tick. Came out wrong: red, going round again. Passed at the second try: green. */
  const verdict = (c: Ctx, size: number, kind: "pass" | "retry" | "fixed", alpha: number) => {
    if (alpha <= 0) return;
    const w = width(), h = height(), q = h * 0.2, { look } = s;
    c.save();
    c.scale(size, size);
    c.globalAlpha = alpha;
    box(c, -w / 2, -h / 2, w, h, 22);
    c.fillStyle = kind === "pass" ? look.screen.bg : kind === "fixed" ? look.pass : "#d8342b";
    c.fill();
    c.strokeStyle = kind === "pass" ? look.screen.tick : "#fff";
    c.lineWidth = h * 0.075;
    c.lineCap = c.lineJoin = "round";
    c.beginPath();
    if (kind !== "retry") {
      c.moveTo(-q, 0);
      c.lineTo(-q * 0.25, q * 0.75);
      c.lineTo(q * 1.1, -q * 0.75);
    } else {
      c.rotate(s.still ? 0 : s.time * 4);
      c.arc(0, 0, q, 0.5, 5.6);
      const x = Math.cos(5.6) * q, y = Math.sin(5.6) * q;
      c.moveTo(x - q * 0.65, y - q * 0.05);
      c.lineTo(x, y);
      c.lineTo(x + q * 0.12, y - q * 0.68);
    }
    c.stroke();
    c.restore();
  };

  /** The car screen: music, next, home. `step` is the lit button, `press` runs 0 to 1 over the three of them. */
  const screen = (c: Ctx, size: number, step: number, press: number | null) => {
    const w = width(), h = height(), { screen: look } = s.look, y = h * 0.02, q = w * 0.04;
    c.save();
    c.scale(size, size);
    box(c, -w / 2 - 3.5, -h / 2 - 3.5, w + 7, h + 7, 25);
    c.fillStyle = "#000";
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = look.edge;
    c.stroke();
    box(c, -w / 2, -h / 2, w, h, 22);
    c.fillStyle = look.bg;
    c.fill();
    if (size > 0.4) {
      c.fillStyle = look.text;
      c.font = `600 16px ${s.sans}`;
      c.fillText("9:41", -w / 2 + 18, -h / 2 + 30);
    }
    c.lineWidth = 5;
    c.lineJoin = c.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * w * 0.29, on = step === i + 1;
      c.beginPath();
      c.arc(x, y, w * 0.115 * (on ? 0.93 : 1), 0, 7);
      c.fillStyle = on ? look.on : look.button;
      c.fill();
      if (size <= 0.12) continue;
      c.fillStyle = c.strokeStyle = on ? look.onIcon : look.icon;
      c.beginPath();
      if (i === 0) {
        c.arc(x - q * 0.5, y + q * 0.8, q * 0.42, 0, 7);
        c.fill();
        c.beginPath();
        c.moveTo(x - q * 0.12, y + q * 0.8);
        c.lineTo(x - q * 0.12, y - q);
        c.lineTo(x + q * 0.8, y - q * 0.6);
      } else if (i === 1) {
        c.moveTo(x - q * 0.8, y - q * 0.8);
        c.lineTo(x + q * 0.3, y);
        c.lineTo(x - q * 0.8, y + q * 0.8);
        c.closePath();
        c.fill();
        c.beginPath();
        c.moveTo(x + q * 0.75, y - q * 0.75);
        c.lineTo(x + q * 0.75, y + q * 0.75);
      } else {
        c.moveTo(x - q, y);
        c.lineTo(x, y - q);
        c.lineTo(x + q, y);
        c.moveTo(x - q * 0.65, y + q * 0.1);
        c.lineTo(x - q * 0.65, y + q * 0.9);
        c.lineTo(x + q * 0.65, y + q * 0.9);
        c.lineTo(x + q * 0.65, y + q * 0.1);
      }
      c.stroke();
    }
    if (press !== null) {
      // A press is one ring on the button.
      const i = Math.floor(press * 3) % 3, ring = part((press * 3) % 1, 0, 0.4);
      if (ring < 1) {
        c.beginPath();
        c.arc((i - 1) * w * 0.29, y, w * (0.115 + 0.035 * easeOut(ring)), 0, 7);
        c.lineWidth = 3;
        c.strokeStyle = rgba(look.on, 0.7 * (1 - ring));
        c.stroke();
      }
    }
    c.restore();
  };

  const paint = (c: Ctx) => {
    const { H, V, W, look, still } = s, { open } = page, deep = deepened(), green = hex(look.pass), [a, b] = payoff();
    box(c, page.x, page.y, page.w, page.h, from.round * (1 - open));
    c.fillStyle = mixRgb(green, hex(look.skills), deep);
    c.fill();
    // Not flat: a little light from where the tick stands.
    const g = c.createRadialGradient(W * 0.3, page.y, 0, W * 0.3, page.y, Math.hypot(W, V));
    g.addColorStop(0, `rgba(${mixRgb(green, [255, 255, 255], 0.1).slice(4, -1)},${part(open, 0.3, 1) * (1 - deep)})`);
    g.addColorStop(1, `rgba(${mixRgb(green, [0, 0, 0], 0.35).slice(4, -1)},${part(open, 0.3, 1) * (1 - deep)})`);
    c.fillStyle = g;
    c.fill();
    // Its tick grows with it, then settles over the figures and leaves with them.
    const settle = smooth(part(open, 0.12, 1)), swell = Math.sin(Math.PI * part(open, 0, 0.9)), drift = still ? 0 : (0.1 * clamp((s.r - a) / (b - a)) - 0.018 + setOff(s.r - b, 0.25)) * H;
    const q = mix(from.h * 0.2, tick.size * 0.5, settle) * (1 + 1.6 * swell);
    c.save();
    c.translate(mix(from.x, tick.x, settle), mix(from.y, tick.y, settle) - drift * settle);
    c.strokeStyle = "#fff";
    c.lineWidth = q * 0.375;
    c.lineCap = c.lineJoin = "round";
    c.beginPath();
    c.moveTo(-q, 0);
    c.lineTo(-q * 0.25, q * 0.75);
    c.lineTo(q * 1.1, -q * 0.75);
    c.stroke();
    c.restore();
  };

  return {
    layout() {
      for (const n of names) fitLine(n, n.parentElement!.clientWidth);
      first.layout();
      second.layout();
      third.layout();
      const mark = s.el("payoff-tick"), size = mark.offsetHeight;
      Object.assign(tick, { x: s.edge + size * 0.62, y: topIn(mark, s.el("payoff")) + size * 0.5, size });
      const text = s.el("retry").firstElementChild as HTMLElement;
      shade = Math.min(1, Math.max(0.42, (text.offsetTop + text.offsetHeight) / s.H + 0.03));
    },
    drawText() {
      const { toyota, grid } = s.tl.hold;
      first.draw(toyota[0] - 0.35, toyota[1] - 0.2);
      second.draw(grid[0] - 0.2, grid[1] - 0.55);
      const [a, b] = payoff(), time = counted(s.still ? 1 : part(s.r, a + 0.34, a + 0.98));
      if (third.draw(a, b) && saved.textContent !== time) saved.textContent = time;
    },
    /** Whether the green page is at this spot of the screen, and still dark enough by day for white words. */
    green: (x: number, y: number) => page.open > 0 && deepened() < 0.35 && s.u > Z.grid[0] && s.u < Z.fall[1] && x >= page.x && x <= page.x + page.w && y >= page.y && y <= page.y + page.h,
    /** Returns whether something on it moves by itself. */
    draw(): boolean {
      const { back: c, r, u, W, H, V, wide, look, still, time } = s;
      const come = part(u, ...Z.dash), shown = smooth(come), wall = easeInOut(part(u, ...Z.grid)), tests = wallTime(s), again = RETRY;
      // Once the green page covers the window, what it uncovers as it goes is the next scene.
      const covered = r >= s.tl.hold.grid[0] + 1.7;
      // While the candle is still setting behind it, the page is already filled.
      if (shown === 1) {
        c.fillStyle = covered ? look.skills : ground(u);
        c.fillRect(0, 0, W, V);
      }
      // The dashboard rises with the scroll, the screen on it, and the road comes out of the dark as the candle goes.
      const rise = still ? 1 : come * (2 - come);
      if (wall < 1) {
        road(smooth(part(come, 0.5, 1)) * (1 - wall), centerX());
        dash(Math.max(1 - rise, part(wall, 0, 0.7)));
      }
      // One step at a time: the sentence a person wrote, then the button presses itself.
      const now = loop(s), at = now % 1, step = Math.floor(now) + 1, press = at > 0.36 ? (step - 1 + (at - 0.36) * 1.5) / 3 : null;
      const columns = wide ? 3 : 2, w = width(), h = height(), size = mix(1, W / (wide ? 5.2 : 2.7) / (w + 26), wall), dx = (w + 26) * size, dy = (h + 26) * size;
      // On a phone the test that fails is in the first row below the words.
      const x0 = mix(centerX(), W / 2, wall), y0 = mix(centerY() + (1 - rise) * sunk(), wide ? H * 0.55 : Math.max(H * 0.55, H * (shade + 0.13) - dy), wall);
      if (wide && shown > 0 && wall < 1) {
        const g = c.createLinearGradient(0, 0, W * 0.62, 0), k = shown * (1 - part(wall, 0, 0.6));
        g.addColorStop(0, rgba(look.road, 0.9 * k));
        g.addColorStop(0.6, rgba(look.road, 0.8 * k));
        g.addColorStop(1, rgba(look.road, 0));
        c.fillStyle = g;
        c.fillRect(0, 0, W, V);
      }
      const rows = covered ? -1 : Math.min(9, Math.ceil(V / dy / 2) + 1);
      for (let j = -rows; j <= rows; j++) for (let i = -columns - 1; i <= columns + 1; i++) {
        const n = (j + 9) * 13 + i + 6, middle = !i && !j, alpha = middle ? 1 : part(wall, 0.02, 0.2), x = x0 + i * dx, y = y0 + j * dy;
        if (!alpha || Math.abs(y - V / 2) > V * 0.7 || Math.abs(x - W / 2) > W * 0.62) continue;
        c.save();
        c.globalAlpha = alpha;
        c.translate(x, y);
        const own = middle && wall < 0.4, running = own ? press : (time * 1.1 + seeded(n)) % 1;
        const failing = wide ? i === 1 && j === 0 : !i && j === 1, done = failing ? part(tests, again.passes, again.passes + 0.05) : part(tests, 0.02 + seeded(n + 77) * 0.34, 0.07 + seeded(n + 77) * 0.34);
        screen(c, size, own ? (running === null ? 0 : step) : (Math.floor((running ?? 0) * 3) % 3) + 1, running);
        if (middle && wall < 0.3) {
          const k = (still ? 1 : 1 - part(at, 0.93, 1)) * (1 - part(wall, 0, 0.3)), say = still ? 1 : easeOut(part(at, 0, 0.1));
          c.textAlign = "center";
          c.fillStyle = look.screen.text;
          c.font = `600 ${Math.round(w * 0.05)}px ${s.sans}`;
          c.globalAlpha = k * say;
          c.fillText(steps[step - 1], 0, h * 0.385 + (1 - say) * 8);
          c.textAlign = "left";
          c.globalAlpha = alpha;
        }
        if (wall > 0.5) {
          if (failing) {
            verdict(c, size, "retry", part(tests, again.fails, again.fails + 0.05) * alpha * (1 - done));
            verdict(c, size, "fixed", done * alpha);
          } else verdict(c, size, "pass", done * alpha);
        }
        c.restore();
      }
      // Behind the words.
      const k = covered ? 0 : part(wall, 0.6, 1);
      if (k > 0) {
        const g = wide ? c.createLinearGradient(0, 0, W * 0.8, 0) : c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, rgba(look.road, k));
        g.addColorStop(wide ? 0.6 : shade, rgba(look.road, k));
        g.addColorStop(wide ? 1 : Math.min(1, shade + 0.1), rgba(look.road, 0));
        c.fillStyle = g;
        c.fillRect(0, 0, W, V);
      }
      const tile = { x: x0 + (wide ? dx : 0), y: y0 + (wide ? 0 : dy) };
      grow(tile.x, tile.y, w * size, h * size, 22 * size);
      if (page.open > 0) paint(c);
      // Once every test has its tick, nothing on the wall moves any more.
      return !still && (wall < 1 || tests < again.passes + 0.05);
    },
  };
}
export type ToyotaScene = ReturnType<typeof createToyota>;
