import { clamp, easeOut, hex, mixRgb, overshoot, part, seeded, smooth, TAU } from "../math";
import { createLines } from "../reveal";
import { box, fitLine, type Ctx, type Stage } from "../stage";
import { Z } from "../timeline";

/** It lights, and what it lights is the text. It goes out the way it came on: the flame sinks and the room goes dark. */
export function createCandle(s: Stage, ground: (u: number) => string) {
  const section = s.el("candle"), name = s.el("candle-name"), lines = createLines(s, section);
  let below = 0;

  const flame = (c: Ctx, x: number, y: number, w: number, h: number, sway: number) => {
    for (const [color, k] of [["#ff8a1f", 1], ["#ffc14a", 0.72], ["#fff6d8", 0.42]] as const) {
      c.fillStyle = color;
      c.beginPath();
      for (let i = 0; i <= 40; i++) {
        const t = (i / 40) * TAU, a = w * k * Math.sin(t) * Math.abs(Math.sin(t / 2)) ** 1.5 * 1.25, up = Math.cos(t) * 0.5 + 0.5;
        c.lineTo(x + a + sway * (up * k) ** 2, y - h * k * up);
      }
      c.fill();
    }
  };

  return {
    layout() {
      fitLine(name, name.parentElement!.clientWidth);
      lines.layout();
      const text = section.firstElementChild as HTMLElement;
      below = text.offsetTop + text.offsetHeight;
    },
    drawText() {
      const [a, b] = s.tl.hold.candle;
      lines.draw(a + 0.02, b + 0.12);
    },
    /** From where it starts to rise. It lights before it has quite come to rest, so the scroll always does something. */
    on: () => s.r > s.tl.hold.candle[0] - 0.4 && s.u < Z.stream[1],
    /** On the coffee it is drawn without the room. Returns whether the flame is burning. */
    draw(c: Ctx): boolean {
      const { r, u, W, H, V, unit, wide, look, still, time } = s, [k0] = s.tl.hold.candle;
      const leave = part(u, ...Z.stream), burning = 1 - smooth(part(leave, 0.02, 0.46)), lit = easeOut(part(r, k0 - 0.06, k0 + 0.38)) * burning, up = easeOut(part(r, k0 - 0.4, k0 + 0.16));
      // On a phone it stands below the text, however long that is.
      const rest = wide ? H * 0.6 : Math.max(H * 0.76, Math.min(H * 0.93, below + (unit / 390) * 112 + 44));
      const top = rest + (1 - up) * H * 0.45, x = wide ? W * 0.75 : W / 2, flicker = still ? 1 : 1 + 0.035 * Math.sin(time * 9) + 0.03 * Math.sin(time * 23.3);
      const flare = still ? 0 : (wide ? 1 : 0.2) * Math.sin(Math.PI * part(r, k0 + 1.1, k0 + 1.6));
      if (c === s.back) {
        c.fillStyle = leave > 0 ? ground(u) : look.room;
        c.fillRect(0, 0, W, V);
      }
      if (lit > 0) {
        // Only as much light as one flame gives.
        const y = top - 66, g = c.createRadialGradient(x, y, 0, x, y, unit * 1.95 * (0.25 + 0.75 * lit) * flicker * (1 + 0.12 * flare));
        for (const [p, a] of [[0, 0.5], [0.08, 0.34], [0.2, 0.2], [0.4, 0.095], [0.65, 0.032], [1, 0]]) {
          g.addColorStop(p, look.day ? `rgba(${look.halo},${Math.min(1, a * lit * 1.7)})` : `rgba(255,${Math.floor(168 - 60 * p)},${Math.floor(92 - 50 * p)},${a * lit})`);
        }
        c.fillStyle = g;
        c.fillRect(0, 0, W, V);
      }
      const alpha = 1 - part(leave, 0.38, 0.5);
      if (alpha <= 0 || up <= 0) return false;
      c.globalAlpha = alpha;
      const w = unit * (wide ? 0.74 : 0.62), left = x - w / 2, wax = (from: string, to: string) => mixRgb(hex(from), hex(to), lit);
      const g = c.createLinearGradient(0, top, 0, top + H * 0.42);
      [["#fff0cf", 0], ["#ffdca4", 0.12], ["#eab273", 0.45], ["#a86430", 1]].forEach(([to, at], i) => g.addColorStop(at as number, wax(look.wax[i], to as string)));
      c.fillStyle = g;
      box(c, left, top, w, V * 1.2, [20, 20, 0, 0]);
      c.fill();
      // Drips.
      c.fillStyle = wax(look.wax[0], "#fff0cf");
      for (const i of [0, 3, 6]) {
        const thick = w * (0.045 + 0.035 * seeded(i + 3));
        box(c, left + w * (0.03 + i * 0.134) - thick / 2, top + 4, thick, (22 + seeded(i) * 84) * (0.35 + 0.65 * lit) * (i ? 0.8 : 1.5), thick / 2);
        c.fill();
      }
      for (const [rx, ry, from, to] of [[w / 2, 11, look.wax[0], "#ffe3ae"], [w * 0.36, 6.5, look.wax[2], "#ffbf62"]] as const) {
        c.beginPath();
        c.ellipse(x, top + 3, rx, ry, 0, 0, 7);
        c.fillStyle = wax(from, to);
        c.fill();
      }
      c.strokeStyle = wax(look.wick, "#2a0f04");
      c.lineWidth = 5;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x, top + 3);
      c.quadraticCurveTo(x + 2, top - 10, x - 1, top - 20);
      c.stroke();
      if (lit > 0) {
        const z = (unit / 390) * (1 + 0.25 * flare) * Math.sqrt(burning);
        const height = 92 + (still ? 0 : 9 * Math.sin(time * 7) + 5 * Math.sin(time * 17)), sway = still ? 0 : Math.sin(time * 3.1) * 5 + clamp(s.dr, -0.05, 0.05) * -260;
        flame(c, x, top - 18, 24 * z * overshoot(part(lit, 0, 0.5)), height * z * overshoot(part(lit, 0, 0.6)), sway);
      }
      c.globalAlpha = 1;
      return lit > 0;
    },
  };
}
export type CandleScene = ReturnType<typeof createCandle>;
