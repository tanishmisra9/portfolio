import { SCREEN_AT } from "../gl/screen";
import { clamp, easeOut, mix, part, smooth } from "../math";
import { createArrival } from "../reveal";
import { show, type Stage } from "../stage";
import { Z } from "../timeline";

interface Photo {
  i: number;
  link: HTMLElement;
  frame: HTMLElement;
  ratio: number;
  row: number;
  /** Place in its row, before the row slides. */
  x: number;
  w: number;
  zoom: number;
}

/** How far the wall has come up, in screens. It starts slower than the page, while the sheet above still uncovers it. */
const risen = (t: number) => {
  const q = clamp(t - 0.3, 0, 0.6);
  return 0.4 * t + 0.6 * ((q * q) / 1.2 + Math.max(0, t - 0.9));
};
/**
 * After the camera: as we come to its screen the wall creeps, long enough for the heading to be read, then gathers to the
 * speed of the page. It never stands.
 */
const followed = (t: number) => {
  const x = t - 0.86;
  return x <= 0 ? 0 : 0.12 * x + 0.88 * (x < 0.4 ? 0 : x < 0.8 ? (x - 0.4) ** 2 / 0.8 : x - 0.6);
};

/**
 * The photo wall: uncropped, shuffled, set in full rows. Scroll carries the wall up at the speed of the page while its rows
 * slide sideways, each against the next. Each row is a strip of film. All of it follows the scroll, both ways.
 */
/** The CSS transform that lays the rectangle `x, y, w, h` on the four corners `q`, in true perspective. */
function onto([x, y, w, h]: number[], [x0, y0, x1, y1, x2, y2, x3, y3]: number[]) {
  const ax = x1 - x2, bx = x3 - x2, cx = x0 - x1 + x2 - x3, ay = y1 - y2, by = y3 - y2, cy = y0 - y1 + y2 - y3, den = ax * by - bx * ay;
  const g = (cx * by - bx * cy) / den, k = (ax * cy - cx * ay) / den;
  // From the unit square, then from the rectangle onto that square.
  const a = (x1 - x0 + g * x1) / w, b = (x3 - x0 + k * x3) / h, d = (y1 - y0 + g * y1) / w, f = (y3 - y0 + k * y3) / h, p = g / w, q = k / h;
  const c = x0 - a * x - b * y, e = y0 - d * x - f * y, n = 1 - p * x - q * y;
  return `matrix3d(${[a / n, d / n, 0, p / n, b / n, f / n, 0, q / n, 0, 0, 1, 0, c / n, e / n, 0, 1].map((v) => v.toFixed(7)).join()})`;
}

export function createPhotos(s: Stage, signal: AbortSignal) {
  const lcd = s.el("lcd"), sheen = lcd.querySelector("i")!, bar = lcd.querySelector("span")!, section = s.el("photos"), heading = s.el("photos-heading"), wall = s.el("wall"), all = s.el("photos-all");
  const title = createArrival(s, [heading], []);
  const photos: Photo[] = [...wall.querySelectorAll<HTMLElement>("[data-ratio]")].map((link, i) => ({
    i, link, frame: link.firstElementChild as HTMLElement, ratio: Number(link.dataset.ratio), row: -1, x: 0, w: 0, zoom: -1,
  }));
  const films = [...wall.querySelectorAll<HTMLElement>(":scope > i")];
  const rig = section.querySelector<HTMLElement>(".rig");
  let rows: { y: number; h: number }[] = [], top = 0, travel = 0, ahead = 0, linkTop = 0, long = 0.6, loading = false;

  /** Whether the camera is there to be gone through: the window has room for it and it has loaded. */
  const through = () => !!s.tl.shot && s.lens;
  const climbed = (t: number) => (through() ? followed(t) : risen(t) - risen(1)) * s.H;
  /**
   * How far a row has slid when it is at height `y`. It goes on the whole time it can be seen: while the wall creeps, `passed`
   * makes up for that, so the slide keeps the speed of the scroll, and the way is long enough (`ahead`) that it never runs out.
   */
  const passed = (t: number) => (through() ? Math.max(0, t - 0.3) * s.H - climbed(t) : 0);
  const slideOf = (row: number, y: number) => {
    const p = part(s.H - y, 0, s.H + rows[row].h + ahead);
    return (row % 2 ? 1 - p : p) * travel;
  };

  /** The scroll position that shows a photo best, and how far off the screen it still is there. */
  const place = (p: Photo) => {
    const { y, h } = rows[p.row], base = s.tl.index.end + 1;
    let best = { r: base, off: Infinity };
    // The last row can still be low in the window when the wall ends, so look a little past that.
    for (let d = 0; d <= long + 0.3; d += long / 160) {
      const at = top + y - climbed(1 + d), x = p.x - slideOf(p.row, at - passed(1 + d));
      // Its middle must be in the window, or pressing where it is does not press it.
      const mx = x + p.w / 2, my = at + h / 2, out = mx < 8 || mx > s.W - 8 || my < s.nav + 8 || my > s.H - 8;
      const lost = (out ? 4 : 0) * (s.W + s.H);
      const off = lost + Math.max(0, -x, x + p.w - s.W) + Math.max(0, s.nav - at, at + h - s.H) + Math.abs(at + h / 2 - s.H / 2) * 0.05;
      if (off < best.off) best = { r: base + d, off };
    }
    return best;
  };

  return {
    /** Returns how far the wall scrolls once it has arrived, in screens. */
    layout(shot: boolean): number {
      // `edge`: the film above and below its photos.
      const { W, H, wide } = s, gap = wide ? Math.max(8, W * 0.007) : 6, edge = wide ? Math.max(12, H * 0.018) : 10, goal = wide ? Math.min(H * 0.37, W * 0.23) : Math.min(H * 0.235, W * 0.46), most = wide ? 5 : 8;
      travel = W * (wide ? 0.46 : 0.75) * (shot ? 1.7 : 1);
      ahead = shot ? H * 1.1 : 0;
      // Every row is filled to the same width: the screen plus the distance it slides.
      const full = W + travel;
      if (!photos.length) return 0.02;
      top = heading.offsetHeight;
      rows = [];
      let row: Photo[] = [], ratio = 0, y = edge;
      for (const p of photos) {
        p.row = -1;
        if (rows.length >= most) continue;
        row.push(p);
        ratio += p.ratio;
        const h = (full - gap * (row.length - 1)) / ratio;
        if (h > goal * 1.06) continue;
        let x = 0;
        for (const q of row) {
          Object.assign(q, { row: rows.length, x, w: q.ratio * h, t: -1, zoom: -1 });
          q.link.style.cssText = `left:${x.toFixed(2)}px;top:${y.toFixed(1)}px;width:${q.w.toFixed(2)}px;height:${h.toFixed(1)}px`;
          x += q.w + gap;
        }
        rows.push({ y, h });
        y += h + 2 * edge + gap * 1.4;
        row = [];
        ratio = 0;
      }
      // Too few photos for one full row stand still, side by side.
      if (!rows.length && row.length) {
        travel = 0;
        const h = Math.min(goal, (W - 2 * s.edge - gap * (row.length - 1)) / ratio);
        let x = s.edge;
        for (const q of row) {
          Object.assign(q, { row: 0, x, w: q.ratio * h, t: -1, zoom: -1 });
          q.link.style.cssText = `left:${x.toFixed(2)}px;top:${edge}px;width:${q.w.toFixed(2)}px;height:${h.toFixed(1)}px`;
          x += q.w + gap;
        }
        rows.push({ y: edge, h });
        y = h + 2 * edge + gap * 1.4;
      }
      // Photos left over after the last full row are left out.
      for (const p of photos) p.link.hidden = p.row < 0;
      // The film itself.
      films.forEach((el, i) => {
        el.hidden = !rows[i];
        if (!rows[i]) return;
        const last = photos.findLast((p) => p.row === i)!;
        el.style.cssText = `left:${-gap}px;top:${(rows[i].y - edge).toFixed(1)}px;width:${(last.x + last.w + 2 * gap).toFixed(1)}px;height:${(rows[i].h + 2 * edge).toFixed(1)}px;--edge:${edge.toFixed(1)}px`;
      });
      const height = y - edge;
      wall.style.top = `${top}px`;
      linkTop = top + height + (wide ? H * 0.01 : 2);
      all.style.top = `${linkTop}px`;
      long = Math.max(0.6, (top + height + all.offsetHeight + H * 0.03 - H * 0.9) / H) + (shot ? 0.39 : 0);
      return long;
    },
    /** Called once the reader is near: nothing is downloaded before that. */
    load() {
      if (loading) return;
      loading = true;
      wall.hidden = false;
      for (const p of photos) {
        const img = p.link.querySelector("img");
        if (!img) continue;
        // The first visitor after a deploy waits for the resizing, and that can time out. A photo that failed is asked for again,
        // by hand: Safari remembers that an address failed, and Firefox does nothing when it is set a second time. The formats
        // are the ones the browser asked for itself, so the picture the server has been making meanwhile is the one that comes.
        // ponytail: it keeps this size if the window grows later. Reloading the page brings the larger one.
        const again = (tries: number) => setTimeout(async () => {
          if (!img.isConnected || signal.aborted) return;
          const got = await fetch(img.currentSrc, { cache: "reload", headers: { Accept: "image/avif,image/webp,*/*" } }).then((r) => (r.ok ? r.blob() : null), () => null);
          if (got) {
            const url = URL.createObjectURL(got);
            img.addEventListener("load", () => URL.revokeObjectURL(url), { once: true });
            // In this order, or Safari also asks for the address in between.
            img.src = url;
            img.removeAttribute("srcset");
          } else if (tries < 3) again(tries + 1);
        }, tries * 2500);
        img.addEventListener("error", () => again(1), { once: true, signal });
        // The rest are not on the wall now, but turning the phone can bring them in.
        if (p.row >= 0) img.setAttribute("loading", "eager");
      }
    },
    /** Tab stops once per album, at the photo that can be seen best: some slide away before their row is up. */
    tabStops() {
      const best = new Map<string, { p: Photo; off: number }>();
      for (const p of photos) {
        p.link.tabIndex = -1;
        if (p.row < 0) continue;
        const album = p.link.getAttribute("href") ?? "", { off } = place(p);
        if (off < (best.get(album)?.off ?? p.w * 0.35)) best.set(album, { p, off });
      }
      for (const { p } of best.values()) p.link.tabIndex = 0;
    },
    /** Scroll position that shows a photo, for the keyboard. */
    stopAt(link: Element): number | null {
      const p = photos.find((q) => q.link === link);
      return p && p.row >= 0 ? place(p).r : null;
    },
    /** `eye`: the screen on the camera's back, while there is a camera. All of this is then the picture on it. */
    draw(eye: { quad: number[]; come: number } | undefined) {
      const { r, u, W, H, V, nav, still, tl } = s, { end } = tl.index, small = eye && eye.come < 1 ? eye : null;
      // Before anything can return: a jump must not leave the wall small.
      wall.toggleAttribute("data-small", !!small);
      if (!small) for (const el of [heading, wall]) el.style.transform = el.style.transformOrigin = "";
      if (r > s.tl.hold.keys[0]) this.load();
      if (!show(section, (!!eye || r > end - (through() ? 0.05 : tl.shot ? 1 : V / H - 0.98)) && u < Z.rise[1] && photos.length > 0)) return;
      const t = r - end, up = climbed(t);
      section.style.transform = `translate3d(0,${(-up).toFixed(2)}px,0)`;
      // On its screen is the top of the wall, the screen's own shape; coming in, that widens to the window itself.
      const shape = SCREEN_AT.w / SCREEN_AT.h, shot = [0, top + 8, W, W / shape];
      if (small) {
        const xs = small.quad.filter((_, i) => !(i % 2)), ys = small.quad.filter((_, i) => i % 2), x0 = Math.min(...xs), y0 = Math.min(...ys);
        const src = [x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0].map((v, i) => mix(shot[i], v, small.come));
        for (const [el, from] of [[heading, 0], [wall, top]] as const) {
          el.style.transformOrigin = "0 0";
          el.style.transform = `translate(0px,${(up - from).toFixed(2)}px) ${onto(src, small.quad)} translate(0px,${(from - up).toFixed(2)}px)`;
        }
      }
      // The camera's own display over the picture. Past the landing its sheen fades and its bar slides away.
      const live = through() && t > -1.5 && t < 1.12;
      lcd.style.display = live ? "block" : "none";
      if (live) {
        // Landed, the screen is a little larger than the window.
        const w = Math.max(W, V * shape) * 1.06, x0 = (W - w) / 2, y0 = (V - w / shape) / 2;
        const quad = small?.quad ?? [x0, y0, x0 + w, y0, x0 + w, y0 + w / shape, x0, y0 + w / shape];
        lcd.style.width = `${W}px`;
        lcd.style.height = `${(W / shape).toFixed(1)}px`;
        sheen.style.opacity = String(1 - smooth(part(t, 0.68, 1)));
        bar.style.transform = `translateY(${(100 * smooth(part(t, 0.78, 1.1))).toFixed(2)}%)`;
        lcd.style.transform = `translate(0px,${up.toFixed(2)}px) ${onto([0, 0, W, W / shape], quad)}`;
      }
      // The camera stands still before the wall that comes up.
      if (rig) rig.style.transform = `translate3d(0,${up.toFixed(2)}px,0)`;
      section.style.opacity = String(1 - part(u, mix(...Z.rise, 0.55), mix(...Z.rise, 0.95)));
      // The heading shows only while it is whole: clear of the curve that uncovers it, and of the menu bar.
      if (through()) {
        heading.style.opacity = String(part(top - up, nav * 0.9, nav + H * 0.03 + (top - nav) * 0.4));
        // Not on the camera's screen: it is what is found on arriving.
        title.to(small ? 0 : part(t, 0.92, 1.1));
      } else {
        heading.style.opacity = String(still ? 1 : Math.min(part(nav - up + H * 0.03 - (1 - t) * H, 0, H * 0.07), part(top - up, nav * 0.9, nav + H * 0.03 + (top - nav) * 0.4)));
        title.to(part(t, 0.44, 0.71));
      }
      const seen = still ? 1 : easeOut(part(-(linkTop - up) / H, -1, -0.86));
      all.style.opacity = String(seen);
      all.style.transform = seen < 1 ? `translateY(${((1 - seen) * 18).toFixed(1)}px)` : "";
      const slides = rows.map((row, i) => `translate3d(${(-slideOf(i, top + row.y - up - passed(t))).toFixed(2)}px,0,0)`);
      rows.forEach((_, i) => (films[i].style.transform = slides[i]));
      for (const p of photos) {
        if (p.row < 0) continue;
        const { y: rowY, h } = rows[p.row], y = top + rowY - up;
        // The first screen of the wall is what the camera shows, so it is there as it will be.
        if (y >= (through() ? Math.max(V * 1.05, top + W / shape) : V * 1.05) || y <= -h - H * 0.1) continue;
        const zoom = still ? 1 : 1.02 + 0.26 * clamp((y + h / 2) / H);
        p.link.style.transform = slides[p.row];
        if (p.zoom !== zoom) {
          p.zoom = zoom;
          p.frame.style.transform = `scale(${zoom.toFixed(4)})`;
        }
      }
    },
  };
}
export type PhotosScene = ReturnType<typeof createPhotos>;
