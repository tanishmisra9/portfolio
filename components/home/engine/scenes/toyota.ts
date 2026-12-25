import { easeInOut, easeOut, mix, part, rgba, seeded, smooth } from "../math";
import { createLines } from "../reveal";
import { box, fitLine, type Ctx, type Stage } from "../stage";
import { Z } from "../timeline";

const LANES = [-0.62, 0.62];

/** Where the test that fails first stands on the wall, and when it fails and passes. The sound uses the same moments. */
export const retry = (wide: boolean) => {
  const n = wide ? 124 : 136;
  return { fails: 0.02 + seeded(n + 77) * 0.34, passes: 0.55 + seeded(n + 31) * 0.33 };
};
export const wallTime = (s: Stage) => part(s.r, s.tl.hold.grid[0] - 0.25, s.tl.hold.grid[1] - 0.35);
/** Seconds into the three steps the screen repeats. */
export const loop = (s: Stage) => (s.still ? 0.8 : (s.time * 0.34) % 3);

/**
 * The car screen that does what a sentence says, by itself. Then it is one of a whole wall of tests: each comes out right,
 * one comes out wrong and is tried again.
 */
export function createToyota(s: Stage, ground: (u: number) => string, steps: readonly string[]) {
  const first = createLines(s, s.el("toyota")), second = createLines(s, s.el("retry")), names = [s.el("toyota-name"), s.el("retry-name")];
  /** How far down the shade behind the words reaches on a phone. */
  let shade = 0.42;

  const width = () => (s.wide ? Math.min(s.W * 0.37, s.H * 0.72) : Math.min(s.W * 0.88, s.H * 0.72));
  const height = () => width() * 0.6;
  const centerX = () => (s.wide ? s.W * 0.95 - width() / 2 - 9 : s.W / 2);
  const centerY = () => s.H * (s.wide ? 0.6 : 0.7);

  const road = (alpha: number, middle: number) => {
    if (alpha <= 0) return;
    const { back: c, W, H, V, u, time, look } = s, horizon = H * 0.4, ground = H - horizon, yAt = (z: number) => horizon + (ground * 0.72) / z;
    if (look.headlights) {
      const g = c.createLinearGradient(0, horizon - H * 0.1, 0, horizon + H * 0.12);
      g.addColorStop(0, "rgba(255,190,110,0)");
      g.addColorStop(0.45, `rgba(255,190,110,${0.16 * alpha})`);
      g.addColorStop(1, "rgba(255,190,110,0)");
      c.fillStyle = g;
      c.fillRect(0, horizon - H * 0.1, W, H * 0.22);
      c.save();
      c.beginPath();
      c.rect(0, horizon, W, V - horizon);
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
    const y0 = yAt(9), color = (a: number) => `rgba(${look.lane},${a * alpha})`;
    const stripe = (X: number, w: number, ya: number, yb: number) => {
      const za = (ground * 0.72) / (ya - horizon), zb = (ground * 0.72) / (yb - horizon);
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

  /** Finished: a tick. Came out wrong: red, going round again. Passed at the second try: green. */
  const verdict = (c: Ctx, size: number, kind: "pass" | "retry" | "fixed", alpha: number) => {
    if (alpha <= 0) return;
    const w = width(), h = height(), q = h * 0.2, { look } = s;
    c.save();
    c.scale(size, size);
    c.globalAlpha = alpha;
    box(c, -w / 2, -h / 2, w, h, 22);
    c.fillStyle = kind === "pass" ? look.screen.bg : kind === "fixed" ? "#1f8f5b" : "#d8342b";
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

  return {
    layout() {
      for (const n of names) fitLine(n, n.parentElement!.clientWidth);
      first.layout();
      second.layout();
      const text = s.el("retry").firstElementChild as HTMLElement;
      shade = Math.max(0.42, (text.offsetTop + text.offsetHeight) / s.H + 0.03);
    },
    drawText() {
      const { toyota, grid } = s.tl.hold;
      first.draw(toyota[0] - 0.35, toyota[1] + 0.12);
      second.draw(grid[0] - 0.2, grid[1] + 0.1);
    },
    /** Returns whether something on it moves by itself. */
    draw(): boolean {
      const { back: c, u, W, H, V, wide, look, still, time } = s;
      const shown = smooth(part(u, ...Z.dash)), wall = easeInOut(part(u, ...Z.grid)), fall = part(u, ...Z.fall), tests = wallTime(s), again = retry(wide);
      if (!fall) {
        c.fillStyle = ground(u);
        c.fillRect(0, 0, W, V);
        if (wall < 1) road(1 - wall, mix(centerX(), W / 2, wall));
      }
      // One step at a time: the sentence a person wrote, then the button presses itself.
      const now = loop(s), at = now % 1, step = Math.floor(now) + 1, press = at > 0.36 ? (step - 1 + (at - 0.36) * 1.5) / 3 : null;
      const columns = wide ? 3 : 2, w = width(), h = height(), size = mix(1, W / (wide ? 5.2 : 2.7) / (w + 26), wall), dx = (w + 26) * size, dy = (h + 26) * size;
      const x0 = mix(centerX(), W / 2, wall), y0 = mix(centerY(), H * 0.55, wall);
      if (wide && shown > 0 && !fall) {
        const g = c.createLinearGradient(0, 0, W * 0.62, 0), k = 1 - part(wall, 0, 0.6);
        g.addColorStop(0, rgba(look.road, 0.94 * k));
        g.addColorStop(0.7, rgba(look.road, 0.88 * k));
        g.addColorStop(1, rgba(look.road, 0));
        c.fillStyle = g;
        c.fillRect(0, 0, W, V);
      }
      const rows = Math.min(9, Math.ceil(V / dy / 2) + 1);
      for (let j = -rows; j <= rows; j++) for (let i = -columns - 1; i <= columns + 1; i++) {
        const n = (j + 9) * 13 + i + 6, middle = !i && !j, alpha = middle ? 1 : part(wall, 0.02, 0.2), x = x0 + i * dx;
        let y = y0 + j * dy;
        if (!alpha || Math.abs(y - V / 2) > V * 0.7 || Math.abs(x - W / 2) > W * 0.62) continue;
        if (fall) y -= part(fall, (columns + 1 + i) * 0.07, 0.65 + (columns + 1 + i) * 0.07) ** 2 * V * 1.5;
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
      if (shown < 1) {
        // Until then the whole scene waits in the dark, and comes up together.
        c.globalAlpha = 1 - shown;
        c.fillStyle = ground(u);
        c.fillRect(0, 0, W, V);
        c.globalAlpha = 1;
      }
      const k = part(wall, 0.6, 1) * (1 - part(fall, 0, 0.4));
      if (k > 0) {
        const g = wide ? c.createLinearGradient(0, 0, W * 0.8, 0) : c.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, rgba(look.road, k));
        g.addColorStop(wide ? 0.6 : shade, rgba(look.road, k));
        g.addColorStop(wide ? 1 : Math.min(1, shade + 0.18), rgba(look.road, 0));
        c.fillStyle = g;
        c.fillRect(0, 0, W, V);
        if (!wide) {
          const b = c.createLinearGradient(0, H * 0.66, 0, H);
          b.addColorStop(0, rgba(look.road, 0));
          b.addColorStop(0.35, rgba(look.road, 0.93 * k));
          c.fillStyle = b;
          c.fillRect(0, H * 0.66, W, V - H * 0.66);
        }
      }
      // Once every test has its tick, nothing on the wall moves any more.
      return !still && (wall < 1 || tests < again.passes + 0.05);
    },
  };
}
export type ToyotaScene = ReturnType<typeof createToyota>;
