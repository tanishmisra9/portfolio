import { clamp, easeOut, mix, part, seeded, smooth } from "../math";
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
  t: number;
  zoom: number;
  slide: number;
  /** Whether it comes up in front of the camera or from behind it. */
  front: boolean;
}

/** How much of the way up is made up for later, in screens. */
const LINGER = 0.3;
/** When the first rows have become the wall, in screens of the way up. */
const SETTLED = 0.72;
/** How much larger the hero is where it passes the camera. */
const NEAR = 1.7;

/** How far the wall has come up, in screens. It starts slower than the page, while the sheet above still uncovers it. When the
    camera has come before it there is nothing to uncover, and it moves with the page. */
const risen = (t: number, plain: boolean) => {
  // It lingers when the heading has just become whole.
  if (plain) return t - LINGER * smooth(part(t, 0.8, 1.35));
  const q = clamp(t - 0.3, 0, 0.6);
  return 0.4 * t + 0.6 * ((q * q) / 1.2 + Math.max(0, t - 0.9));
};

/**
 * The photo wall: uncropped, shuffled, set in full rows. Scroll carries the wall up at the speed of the page while its rows
 * slide sideways, each against the next. Each photo grows from small to its place in the row, coming from the side its row
 * travels from. All of it follows the scroll, both ways.
 */
export function createPhotos(s: Stage) {
  const section = s.el("photos"), heading = s.el("photos-heading"), wall = s.el("wall"), all = s.el("photos-all");
  const title = createArrival(s, [heading], []);
  const photos: Photo[] = [...wall.querySelectorAll<HTMLElement>("[data-ratio]")].map((link, i) => ({
    i, link, frame: link.firstElementChild as HTMLElement, ratio: Number(link.dataset.ratio), row: -1, x: 0, w: 0, t: -1, zoom: -1, slide: NaN, front: true,
  }));
  const rig = section.querySelector<HTMLElement>(".rig");
  /** The one that is reflected in the camera's glass, and that the camera ends up behind. */
  let hero: Photo | undefined;
  let rows: { y: number; h: number }[] = [], top = 0, height = 0, travel = 0, linkTop = 0, long = 0.6, loading = false;

  const climbed = (t: number) => (risen(t, !!s.tl.shot) - risen(1, !!s.tl.shot)) * s.H;
  const slideOf = (row: number, y: number) => {
    const p = part(s.H - y, 0, s.H + rows[row].h);
    return (row % 2 ? 1 - p : p) * travel;
  };

  /** 0 to 1: how far a photo has grown into its place when its row is at height `y`. Each has its own moment. */
  const grown = (p: Photo, y: number) => {
    const k = seeded(p.i * 3 + p.row * 7 + 2);
    return part((y + rows[p.row].h / 2) / s.H, 1.12 - 0.3 * k, 0.78 - 0.3 * k);
  };
  /** The scroll position that shows a photo best, and how far off the screen it still is there. */
  const place = (p: Photo) => {
    const { y, h } = rows[p.row], base = s.tl.index.end + 1;
    let best = { r: base, off: Infinity };
    // The last row is still growing when the wall ends, so look a little past that.
    for (let d = 0; d <= long + 0.3; d += long / 40) {
      const at = top + y - climbed(1 + d), x = p.x - slideOf(p.row, at);
      const off = Math.max(0, -x, x + p.w - s.W) + Math.max(0, s.nav - at, at + h - s.H) + Math.abs(at + h / 2 - s.H / 2) * 0.05 + (s.still ? 0 : (1 - grown(p, at)) * s.W);
      if (off < best.off) best = { r: base + d, off };
    }
    return best;
  };

  return {
    title,
    /** Returns how far the wall scrolls once it has arrived, in screens. */
    layout(shot: boolean): number {
      const { W, H, wide } = s, gap = wide ? Math.max(8, W * 0.007) : 6, goal = wide ? Math.min(H * 0.37, W * 0.23) : Math.min(H * 0.235, W * 0.46), most = wide ? 5 : 8;
      travel = W * (wide ? 0.46 : 0.75);
      // Every row is filled to the same width: the screen plus the distance it slides.
      const full = W + travel;
      if (!photos.length) return 0.02;
      top = heading.offsetHeight;
      rows = [];
      let row: Photo[] = [], ratio = 0, y = 0;
      for (const p of photos) {
        p.row = -1;
        if (rows.length >= most) continue;
        row.push(p);
        ratio += p.ratio;
        const h = (full - gap * (row.length - 1)) / ratio;
        if (h > goal * 1.06) continue;
        let x = 0;
        for (const q of row) {
          Object.assign(q, { row: rows.length, x, w: q.ratio * h, t: -1, zoom: -1, slide: NaN });
          q.link.style.cssText = `left:${x.toFixed(2)}px;top:${y.toFixed(1)}px;width:${q.w.toFixed(2)}px;height:${h.toFixed(1)}px`;
          x += q.w + gap;
        }
        rows.push({ y, h });
        y += h + gap;
        row = [];
        ratio = 0;
      }
      // Too few photos for one full row stand still, side by side.
      if (!rows.length && row.length) {
        travel = 0;
        const h = Math.min(goal, (W - 2 * s.edge - gap * (row.length - 1)) / ratio);
        let x = s.edge;
        for (const q of row) {
          Object.assign(q, { row: 0, x, w: q.ratio * h, t: -1, zoom: -1, slide: NaN });
          q.link.style.cssText = `left:${x.toFixed(2)}px;top:0;width:${q.w.toFixed(2)}px;height:${h.toFixed(1)}px`;
          x += q.w + gap;
        }
        rows.push({ y: 0, h });
        y = h + gap;
      }
      // The red Ferrari front if it is in the first row, or whatever stands nearest the middle there.
      const first = photos.filter((p) => p.row === 0), at = (p: Photo) => p.x - slideOf(0, top) + p.w / 2;
      hero = first.find((p) => /ferrari|prancing horse/i.test(p.link.querySelector("img")?.alt ?? "") && at(p) > 0 && at(p) < W) ?? first.sort((a, b) => Math.abs(at(a) - W / 2) - Math.abs(at(b) - W / 2))[0];
      for (const p of photos) {
        p.link.toggleAttribute("data-hero", p === hero);
        // The rest of its row comes from behind the camera, the next row in front of it.
        p.front = p.row !== 0 || p === hero;
        p.link.style.zIndex = p === hero ? "4" : p.front ? "3" : "1";
      }
      // It comes close to us on its way, and has to be sharp there too.
      const img = hero?.link.querySelector("img");
      if (img) img.sizes = `${Math.ceil(hero!.w * NEAR)}px`;
      // Photos left over after the last full row are left out.
      for (const p of photos) p.link.hidden = p.row < 0;
      height = y;
      wall.style.top = `${top}px`;
      linkTop = top + height + (wide ? H * 0.01 : 2);
      all.style.top = `${linkTop}px`;
      long = Math.max(0.6, (top + height + all.offsetHeight + H * 0.03 - H * 0.9) / H) + (shot ? risen(1, true) - 1 + LINGER : 0);
      return long;
    },
    /** Where the hero's place in the wall is now, on the screen. */
    hero() {
      if (!hero) return null;
      const { y: rowY, h } = rows[0], y = top + rowY - climbed(s.r - s.tl.index.end);
      return { x: hero.x - slideOf(0, y), y, w: hero.w, h };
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
          if (!img.isConnected) return;
          const got = await fetch(img.currentSrc, { cache: "reload", headers: { Accept: "image/avif,image/webp,*/*" } }).then((r) => (r.ok ? r.blob() : null), () => null);
          if (got) {
            const url = URL.createObjectURL(got);
            img.addEventListener("load", () => URL.revokeObjectURL(url), { once: true });
            // In this order, or Safari also asks for the address in between.
            img.src = url;
            img.removeAttribute("srcset");
          } else if (tries < 3) again(tries + 1);
        }, tries * 2500);
        img.addEventListener("error", () => again(1), { once: true });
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
    /** `behind`: whether the camera is there. */
    draw(behind: boolean) {
      const { r, u, W, H, V, nav, still, tl } = s, { end } = tl.index;
      if (r > s.tl.hold.keys[0]) this.load();
      if (!show(section, (behind || r > end - (tl.shot ? 0.05 : V / H - 0.98)) && u < Z.rise[1] && photos.length > 0)) return;
      const t = r - end, up = climbed(t);
      section.style.transform = `translate3d(0,${(-up).toFixed(2)}px,0)`;
      // The camera stands still behind the wall that comes up.
      if (rig) rig.style.transform = `translate3d(0,${up.toFixed(2)}px,0)`;
      section.style.opacity = String(1 - part(u, mix(...Z.rise, 0.55), mix(...Z.rise, 0.95)));
      // The heading shows only while it is whole: clear of the curve that uncovers it, and of the menu bar.
      if (tl.shot) {
        // Once the camera has gone back among the photos, below it.
        heading.style.opacity = String(part(top - up, nav * 0.9, nav + H * 0.03 + (top - nav) * 0.4));
        title.to(part(t, 0.64, 0.84));
      } else {
        heading.style.opacity = String(still ? 1 : Math.min(part(nav - up + H * 0.03 - (1 - t) * H, 0, H * 0.07), part(top - up, nav * 0.9, nav + H * 0.03 + (top - nav) * 0.4)));
        title.to(part(t, 0.44, 0.71));
      }
      const seen = still ? 1 : easeOut(part(-(linkTop - up) / H, -1, -0.86));
      all.style.opacity = String(seen);
      all.style.transform = seen < 1 ? `translateY(${((1 - seen) * 18).toFixed(1)}px)` : "";
      for (const p of photos) {
        if (p.row < 0) continue;
        const { y: rowY, h } = rows[p.row], y = top + rowY - up;
        if (y >= V * (tl.shot && p.row < 2 ? 1.7 : 1.05) || y <= -h - H * 0.1) continue;
        const k = seeded(p.i * 3 + p.row * 7 + 2), m = (y + h / 2) / H, side = p.row % 2 ? -1 : 1, slide = Math.round(slideOf(p.row, y) * 100) / 100;
        const amid = !!tl.shot && p.row < 2, at = still ? 1 : amid ? part(t, -0.2, SETTLED) : grown(p, y), zoom = still ? 1 : 1.02 + 0.26 * clamp(m);
        if (p.t !== at || p.slide !== slide) {
          p.t = at;
          p.slide = slide;
          const q = easeOut(at);
          p.link.style.opacity = String(smooth(part(at, 0, 0.3)));
          p.link.style.pointerEvents = at > 0.6 ? "" : "none";
          let x = side * (1 - q) * h * 0.45 - slide, down = (1 - q) * h * (0.1 + 0.3 * k), size = mix(0.42, 1, q);
          if (amid) {
            // Around the camera, nearer to us or further away than it, and larger or smaller for that. What is nearer comes up
            // faster. Then each takes its place in the wall.
            const place = smooth(part(t, 0.32 - 0.1 * k, SETTLED)), big = p === hero ? NEAR : p.front ? 1.1 + 0.3 * k : 0.62 + 0.2 * k;
            size = mix(big, 1, place);
            x = (p === hero ? W * 0.05 : (p.x - slide + p.w / 2 - W / 2) * (big - 1) * 0.5) * (1 - place) - slide;
            down = -H * (p === hero ? 0.36 : p.row ? 0.34 + 0.16 * k : p.front ? 0.02 + 0.12 * k : 0.14 + 0.2 * k) * smooth(part(t, -0.1, 0.4)) * (1 - place);
            p.link.style.opacity = "1";
          }
          p.link.style.transform = `translate3d(${x.toFixed(2)}px,${down.toFixed(1)}px,0)${size !== 1 ? ` scale(${size.toFixed(4)})` : ""}`;
        }
        if (at && p.zoom !== zoom) {
          p.zoom = zoom;
          p.frame.style.transform = `scale(${zoom.toFixed(4)})`;
        }
      }
    },
  };
}
export type PhotosScene = ReturnType<typeof createPhotos>;
