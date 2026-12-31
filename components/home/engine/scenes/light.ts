/** The light in "How I got here" (memory.ts): a pool of color around every moment. */
import { clamp, hex, seeded, smooth } from "../math";
import { sheet } from "../stage";

/** The light of each period, in the dark and by day. Around the colors of `look.sky`. */
const POOLS = { night: ["#15305a", "#4b351b", "#143c45"], day: ["#dcecf8", "#f8ecca", "#e2eef0"] };
/** Light on the words of each period, out of focus. */
export const GLOW = ["#cbd8ee", "#f3dcb8", "#c3dede"];

/** An uneven pool: long soft shapes over each other, so that no edge or ring can be made out. Worked out in real numbers and
    rounded with a little noise at the very end, or dark colors show steps. */
const pool = (color: string, seed: number) => {
  const w = 330, h = 220, gw = 61, gh = 41, grid = new Float32Array(gw * gh), k = (i: number, j: number) => seeded(seed * 97 + i * 5 + j);
  for (let i = 0; i < 18; i++) {
    const big = i < 3, turn = (k(i, 3) - 0.5) * 0.5, x0 = 0.5 + (k(i, 0) - 0.5) * (big ? 0.05 : 0.7), y0 = 0.5 + (k(i, 1) - 0.5) * (big ? 0.08 : 0.7);
    const rx = big ? 0.26 : 0.09 + 0.16 * k(i, 2), ry = big ? 0.24 : 0.035 + 0.07 * k(i, 4), a = big ? 0.27 : i % 3 ? 0.13 : -0.13;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const u = x / (gw - 1) - x0, v = y / (gh - 1) - y0;
      grid[y * gw + x] += a * Math.exp(-(((u + v * turn) / rx) ** 2) - ((v - u * turn) / ry) ** 2);
    }
  }
  const [r, g, b] = hex(color);
  return sheet(w, h, (c) => {
    const d = c.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const gx = (x / w) * (gw - 1), gy = (y / h) * (gh - 1), ix = Math.floor(gx), iy = Math.floor(gy), fx = smooth(gx - ix), fy = smooth(gy - iy), at = iy * gw + ix;
      const v = (grid[at] * (1 - fx) + grid[at + 1] * fx) * (1 - fy) + (grid[at + gw] * (1 - fx) + grid[at + gw + 1] * fx) * fy;
      const edge = smooth(clamp((1 - Math.hypot((2 * x) / w - 1, (2 * y) / h - 1)) * 2.4)), i = (y * w + x) * 4;
      d.data[i] = r;
      d.data[i + 1] = g;
      d.data[i + 2] = b;
      d.data[i + 3] = Math.max(0, v) * edge * 255 + seeded(i) - 0.5;
    }
    c.putImageData(d, 0, 0);
  });
};

/** Keeps the dark colors from showing steps, and from looking drawn. The same on every load, or the scroll check cannot
    compare two pages. */
const grain = () =>
  sheet(180, 180, (c) => {
    const d = c.createImageData(180, 180);
    for (let i = 0; i < d.data.length; i += 4) {
      d.data[i] = d.data[i + 1] = d.data[i + 2] = seeded(i) < 0.5 ? 0 : 255;
      d.data[i + 3] = seeded(i + 1) * 13;
    }
    c.putImageData(d, 0, 0);
  });

export function createLight(section: HTMLElement, tints: number[], day: boolean) {
  const sky = document.createElement("div"), pane = document.createElement("div");
  sky.className = "sky";
  sky.ariaHidden = "true";
  const colors = POOLS[day ? "day" : "night"];
  // One of each color. The next moment of the same period gets it the other way around.
  const drawn = new Map<number, HTMLCanvasElement>();
  const pools: HTMLCanvasElement[] = [];
  const film = document.createElement("i");
  film.style.backgroundImage = `url(${grain().toDataURL()})`;
  pane.append(film);
  sky.append(pane);
  section.prepend(sky);
  return {
    get ready() {
      return pools.length === tints.length;
    },
    /** Draws the next pool. One a frame. */
    draw() {
      const tint = tints[pools.length], first = drawn.get(tint), el = first ? sheet(first.width, first.height, (c) => (c.scale(-1, 1), c.drawImage(first, -first.width, 0))) : pool(colors[tint % colors.length], tint + 1);
      if (!first) drawn.set(tint, el);
      film.before(el);
      pools.push(el);
    },
    /** `d`: how far the camera is from the moment it belongs to. */
    move(i: number, x: number, y: number, d: number) {
      const on = smooth(clamp(1 - d / 1.5)), el = pools[i];
      if (!el) return;
      el.style.visibility = on ? "" : "hidden";
      if (!on) return;
      el.style.opacity = on.toFixed(3);
      el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)`;
    },
    /** Each pool that can be seen, where it is on the screen, for the lens at the end. */
    pictures() {
      const k = Number(pane.style.opacity || 1);
      return pools.filter((el) => !el.style.visibility && Number(el.style.opacity) * k > 0.01).map((el) => ({ el, box: el.getBoundingClientRect(), seen: Number(el.style.opacity) * k }));
    },
    show(k: number) {
      pane.style.opacity = k.toFixed(3);
    },
  };
}
