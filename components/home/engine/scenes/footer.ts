import { easeOut, mix, part, smooth } from "../math";
import { createArrival } from "../reveal";
import { show, wipe, type Ctx, type Stage } from "../stage";
import { Z } from "../timeline";

/**
 * A sun, or a moon, and three plain hills. They come up from below, the far one first, and cover the last photos as they
 * scroll away. The page's own color is the top of the sky, so nothing flips. The site's footer sits on the nearest hill.
 */
export function createFooter(s: Stage, c: Ctx) {
  const section = s.el("contact"), body = section.firstElementChild as HTMLElement;
  const text = createArrival(s, [], [...body.children] as HTMLElement[]);
  let tall = 230, sized = false;
  const ridge = (l: number, x: number) => Math.sin((x / Math.max(s.W, s.H * 0.7)) * 4.4 + [0.4, 3.1, 5.4][l]) * s.H * [0.04, 0.034, 0.012][l];

  return {
    text,
    layout() {
      tall = body.offsetHeight + Math.max(18, s.H * 0.035) + 34;
      sized = false;
    },
    draw() {
      const { u, W, H, V, wide } = s, { land } = s.look;
      if (show(section, u > Z.contact[0])) text.to(part(u, ...Z.contact));
      if (!show(c.canvas, u >= Z.rise[0])) {
        // Its pixels are given back while it is not on screen.
        if (sized || c.canvas.width > 1) c.canvas.width = c.canvas.height = 1;
        sized = false;
        return;
      }
      if (!sized) {
        c.canvas.width = W * s.dpr;
        c.canvas.height = V * s.dpr;
        sized = true;
      }
      wipe(s, c);
      // Behind the hills the sun has come as far as the edge of the nearest one when that is nearly in place, and from there it rises
      // evenly until the page ends, or the last bit of scroll would do nothing. Always
      // over that hill: with a tall footer in a low window it is a high one.
      const z = part(u, ...Z.rise), up = mix(...Z.rise, 0.8), dawn = H - tall + H * 0.03, g = c.createLinearGradient(0, 0, 0, H * 0.56);
      g.addColorStop(0, `rgba(${land.sky},0)`);
      g.addColorStop(1, `rgba(${land.sky},${smooth(part(z, 0.12, 0.8))})`);
      c.fillStyle = g;
      c.fillRect(0, 0, W, V);
      c.fillStyle = land.sun;
      c.beginPath();
      c.arc(W * (wide ? 0.7 : 0.68), u < up ? mix(V + H * 0.12, dawn, part(z, 0.16, 0.8)) : mix(dawn, Math.min(H * 0.33, H - tall - H * 0.03), part(u, up, Z.end)), H * 0.055, 0, 7);
      c.fill();
      for (let l = 0; l < 3; l++) {
        const e = easeOut(part(z, l * 0.11, 0.7 + l * 0.15)), y0 = l === 2 ? H - tall - H * 0.02 : mix(H * 0.5, H - tall, l * 0.45), down = (1 - e) * (H * 0.72 + l * H * 0.12 + V - H);
        c.fillStyle = land.hills[l];
        c.beginPath();
        c.moveTo(0, V + 2);
        for (let x = 0; x <= W + 6; x += 6) c.lineTo(x, y0 + ridge(l, x) + down);
        c.lineTo(W + 6, V + 2);
        c.fill();
      }
    },
  };
}
export type FooterScene = ReturnType<typeof createFooter>;
