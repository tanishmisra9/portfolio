// "How I got here", and the camera it ends in. Can each one be read, does the camera move with some weight but never stop or
// rush, does what was read keep still, does the page hand the view to the glass without it showing, and are the photos seen only
// on the screen at the camera's back until that is all there is?
import { check, finish, open, sleep } from "./open.mjs";

// The `step`s of `WORLD` in engine/scenes/memory.ts, added up.
const STOPS = [0, 0.46, 1.02, 1.66, 2.18, 2.7];
const one = async (width, height) => {
  const { browser, page } = await open({ width, height });
  await page.waitForSelector(".home[data-lens]");
  // Snow falls over everything in the holidays.
  await page.addStyleTag({ content: ".snow { display: none !important; }" });
  // Without the camera and the lens many of the rules here have to fail.
  if (process.env.BREAK) await page.addStyleTag({ content: ".home .step { transform: translateY(-50%) !important; visibility: visible !important; } .home .step h3 { opacity: 1 !important; } .home .rig { visibility: hidden !important; } .home [data-el=\"wall\"] > i { transform: none !important; } .home .aside { pointer-events: none !important; left: 30% !important; }" });
  const at = `${width}x${height}`, [top, lift] = await page.evaluate(() => { const e = document.querySelector(".moments"); return [e.getBoundingClientRect().top + scrollY, e.offsetHeight / innerHeight - 1]; }).then(([y, all]) => [y, all - STOPS[5] - 1.54]);
  /** Scrolls there and waits until nothing moves any more. Returns every moment: where it is, how large, how clear. */
  const look = (y) => page.evaluate(async (y) => {
    const all = [...document.querySelectorAll(".step")], now = () => all.map((e) => e.style.transform + e.style.opacity).join() + (document.querySelector(".rig")?.dataset.wide ?? "") + (document.querySelector('[data-el="wall"]')?.style.transform ?? "");
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    scrollTo(0, y);
    await frame();
    // A long way inside the camera's flight is played through at the engine's own speed, not jumped.
    for (let i = 0, same = 0, was = ""; i < 240 && same < 6; i++) {
      await frame();
      const is = now();
      same = is === was ? same + 1 : 0;
      was = is;
    }
    return all.map((e) => {
      const box = (p) => { const g = document.createRange(); g.selectNodeContents(p); const { left, right, top, bottom } = g.getBoundingClientRect(); return { left, right, top, bottom }; };
      const own = (x) => (x.style.opacity === "" ? 1 : Number(x.style.opacity)), h3 = e.querySelector("h3"), small = [...e.querySelectorAll("p, ul")], r = e.getBoundingClientRect(), there = getComputedStyle(e).visibility === "visible";
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width / e.offsetWidth, tall: r.height / e.offsetHeight, seen: there ? own(e) : 0, sharp: there ? own(h3) * own(e) : 0, print: own(small[0]), head: box(h3), text: [h3, ...small].map(box) };
    });
  }, y);
  const spot = (v) => { const i = Math.min(4, Math.floor(v)); return top + (STOPS[i] + (STOPS[i + 1] - STOPS[i]) * (v - i)) * height; }, after = (a) => top + (STOPS[5] + lift + a) * height;
  await look(top);
  await sleep(2500);

  // The focus that slips on arriving: now and then, each pass its own, and never while nothing is scrolled.
  await page.evaluate(() => {
    const was = Element.prototype.animate;
    window.slips = [];
    Element.prototype.animate = function (k, o) {
      if (this.matches(".step h3")) window.slips.push({ who: this.textContent, px: parseFloat(k[1].filter.slice(5)), ms: o.duration });
      return was.call(this, k, o);
    };
  });
  const passes = [];
  for (let pass = 0; pass < 2; pass++) {
    for (let n = 0; n <= 5; n++) await look(spot(n));
    passes.push(await page.evaluate(() => window.slips.splice(0)));
    await look(top);
    await page.evaluate(() => window.slips.splice(0));
  }
  await look(spot(3));
  await page.evaluate(() => window.slips.splice(0));
  await sleep(600);
  const resting = await page.evaluate(() => window.slips.length), slips = passes.flat();
  check(`${at}: the focus slips on some arrivals, not all`, passes.every((p) => p.length >= 1 && p.length <= 3), passes.map((p) => p.length).join(" "));
  check(`${at}: differently each pass, briefly and by under a pixel`, JSON.stringify(passes[0]) !== JSON.stringify(passes[1]) && slips.every((v) => v.ms >= 100 && v.ms <= 180 && v.px > 0 && v.px < 1), slips.map((v) => `${v.px}px/${Math.round(v.ms)}ms`).join(" "));
  check(`${at}: and not while it is being read`, resting === 0, String(resting));
  await look(top);

  const square = [], early = [], over = [], kept = [];
  for (let n = 0; n <= 5; n++) {
    const now = await look(spot(n)), m = now[n];
    square.push(m.sharp === 1 && m.print === 1 && Math.abs(m.size - 1) < 0.012 && Math.abs(m.tall - 1) < 0.012);
    if (now[n + 1]) early.push(now[n + 1].sharp);
    const [l, r, t, b] = [Math.min(...m.text.map((q) => q.left)), Math.max(...m.text.map((q) => q.right)), Math.min(...m.text.map((q) => q.top)), Math.max(...m.text.map((q) => q.bottom))];
    if (l < 0 || r > width || t < 60 || b > height) over.push(`${n} is cut off`);
    now.forEach((o, i) => i !== n && o.seen > 0.5 && o.head.bottom > t && o.head.top < b && o.head.right > l && o.head.left < r && over.push(`${i} on ${n}`));
    kept.push(now.slice(0, n).filter((o) => o.seen > 0.03 && o.head.bottom > 0 && o.head.right > 0 && o.head.left < width).length);
  }
  check(`${at}: each one is faced squarely and is sharp, small print too`, square.every(Boolean), square.join(" "));
  check(`${at}: the next one cannot be read yet`, early.every((v) => v < 0.05), early.join(" "));
  check(`${at}: the one being read is whole, and nothing bright lies on it`, !over.length, over.join(", "));
  check(`${at}: the ones before it are still there`, kept.every((v, n) => v >= Math.min(n, 2)), kept.join(" "));

  const stops = [];
  for (let n = 0; n < 5; n++) for (const k of [0.25, 0.5, 0.75]) stops.push(Math.max(...(await look(spot(n + k))).map((o) => (o.head.top > 0 && o.head.bottom < height ? o.sharp : 0))));
  check(`${at}: stopped on the way, a headline can still be read`, Math.min(...stops) > 0.45, stops.map((v) => v.toFixed(2)).join(" "));

  // The speed of what is being read, across the whole story.
  const speeds = [], turns = [], still = [], step = height * 0.03;
  let before = null, last = [];
  for (let y = top; y <= spot(5); y += step) {
    const now = await look(y), n = now.reduce((a, o, j) => (o.sharp * (1 - Math.abs(o.y - height / 2) / height) > now[a].sharp * (1 - Math.abs(now[a].y - height / 2) / height) ? j : a), 0);
    const moved = before && now.map((o, i) => Math.hypot(o.x - before[i].x, o.y - before[i].y) / step);
    if (moved) {
      speeds.push(moved[n]);
      // Two moments later it has settled.
      const c = STOPS.findLastIndex((v) => v * height <= y - step - top + 1);
      still.push(...moved.slice(0, Math.max(0, c)));
      // Of the same one: the eye goes over from one to the next, the camera does not jump there.
      if (last.length) turns.push(Math.abs(moved[n] - last[n]));
      last = moved;
    }
    before = now;
  }
  check(`${at}: it slows down to be read but never stops, and never rushes`, Math.min(...speeds) > 0.1 && Math.max(...speeds) < 2.1, `${Math.min(...speeds).toFixed(2)} to ${Math.max(...speeds).toFixed(2)} px per px${process.env.LIST ? ` ${speeds.map((v) => v.toFixed(1)).join(" ")}` : ""}`);
  check(`${at}: and never jolts`, Math.max(...turns) < 0.75, Math.max(...turns).toFixed(2));

  check(`${at}: what was read stays about where it is`, Math.max(...still) < 0.12, `at most ${Math.max(...still).toFixed(3)} px per px`);

  // What cannot be seen may be anywhere.
  const same = (a, b) => a.every((o, j) => (o.seen < 0.01 && b[j].seen < 0.01) || Math.abs(o.y - b[j].y) < 1 && Math.abs(o.x - b[j].x) < 1), half = await look(spot(2.4));
  await sleep(500);
  check(`${at}: at rest nothing goes on moving`, same(half, await look(spot(2.4))));
  await look(after(1.4));
  check(`${at}: the same on the way back`, same(half, await look(spot(2.4))));

  // The heading first: no moment until it is all there, and then the first one comes in by itself.
  const opening = [];
  for (const from of [0.6, 0.45, 0.2, 0]) {
    const all = await look(top - from * height);
    opening.push({ from, first: all[0].seen, any: Math.max(...all.map((o) => o.seen)), title: await page.evaluate(() => Math.min(...[...document.querySelectorAll('[data-sheet="journey"] h2 [data-word]')].map((e) => Number(getComputedStyle(e).opacity)))) });
  }
  check(`${at}: the heading is there before any moment`, opening[0].any < 0.02 && opening[1].any < 0.02 && opening[1].title > 0.9, opening.map((o) => `${o.from}: ${o.any.toFixed(2)}/${o.title.toFixed(2)}`).join("  "));
  check(`${at}: and the first one is then revealed`, opening[2].first > 0.05 && opening[2].first < 0.95 && opening[3].first > 0.95, opening.map((o) => o.first.toFixed(2)).join(" "));

  // The list: at the very end, after the last moment has left, all of it on the screen, and its link takes a click.
  const list = await page.evaluate(() => [...document.querySelectorAll(".step h3, .aside h3")].map((e) => e.textContent).join("|"));
  check(`${at}: the list comes last`, /Data Mine\.\|Certifications along the way\.$/.test(list), list);
  const links = [];
  for (const d of [-0.03, 0, 0.03]) {
    await look(after(d));
    links.push(await page.evaluate(() => { const l = document.querySelector(".aside .links a"), r = l.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && l.contains(hit); }));
  }
  check(`${at}: its link takes a click`, links.every(Boolean), links.join(" "));

  await look(after(0));
  const listed = () => page.evaluate(() => { const e = document.querySelector(".aside"), b = e.getBoundingClientRect(); return { seen: Number(e.style.opacity || 1), whole: b.top > 60 && b.bottom < innerHeight }; });
  const there = await look(after(0)), mine = await listed();
  check(`${at}: the list has the view to itself`, mine.seen === 1 && mine.whole && there.every((o) => o.sharp < 0.05), `list ${mine.seen}, moments ${there.map((o) => o.sharp.toFixed(2)).join(" ")}`);
  check(`${at}: and the last moment joins the ones before it`, there[5].seen > 0.1 && there[5].size < 0.85, `${there[5].seen.toFixed(2)} at ${there[5].size.toFixed(2)}`);
  const edges = await page.evaluate(() => ["h3", "li", ".links a span.relative"].map((q) => { const g = document.createRange(); g.selectNodeContents(document.querySelector(`.aside ${q}`)); return Math.min(...[...g.getClientRects()].filter((b) => b.width > 9 && b.left > 1).map((b) => b.left)); }));
  check(`${at}: and all of it starts on one edge`, Math.max(...edges) - Math.min(...edges) < 4, edges.map((v) => v.toFixed(1)).join(" "));

  // The handoff: the same scroll with the page over the glass and without it. Small, or the grain counts for more than the words.
  const take = async (opacity) => {
    await page.evaluate((o) => { document.querySelector('[data-sheet="journey"]').style.opacity = o; }, opacity);
    await sleep(200);
    return (await page.screenshot({ type: "png" })).toString("base64");
  };
  await look(after(0.198));
  await sleep(900);
  const pair = [await take("1"), await take("0")];
  const changed = await page.evaluate(async (pair) => {
    const [a, b] = await Promise.all(pair.map(async (src) => {
      const img = new Image();
      img.src = `data:image/png;base64,${src}`;
      await img.decode();
      const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.width / 3), height: Math.round(img.height / 3) }).getContext("2d");
      c.drawImage(img, 0, 0, c.canvas.width, c.canvas.height);
      return c.getImageData(0, 0, c.canvas.width, c.canvas.height).data;
    }));
    let n = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i + 1] - b[i + 1]) > 40) n++;
    return n / (a.length / 4);
  }, pair);
  check(`${at}: the page hands the view to the glass without it showing`, changed < 0.004, `${(changed * 100).toFixed(2)} % of the picture differs`);
  await page.evaluate(() => { document.querySelector('[data-sheet="journey"]').style.opacity = ""; });
  await look(after(0));
  await look(spot(5));
  const before5 = await listed();
  check(`${at}: the last moment has the view to itself first`, before5.seen < 0.01, `list ${before5.seen}`);
  await look(after(0));

  // Nothing is rearranged for the lens: they only go back a little.
  const ends = [];
  for (const a of [0, 0.08, 0.16, 0.24, 0.32]) ends.push(await look(after(a)));
  const drift = Math.max(...ends[0].flatMap((o, i) => ends.map((e) => Math.hypot(e[i].x - o.x, e[i].y - o.y) / Math.hypot(width, height))));
  check(`${at}: nothing is rearranged before the lens`, drift < 0.06, `${(drift * 100).toFixed(1)} % of the window`);
  const out = [];
  for (let a = 0.4; a < 2; a += 0.08) {
    const now = await look(after(a));
    out.push({ a, words: Math.max(...now.map((o) => o.sharp)), ...(await page.evaluate(() => {
      const rig = document.querySelector(".rig"), title = document.querySelector('[data-el="photos-heading"]'), t = title.querySelector("span").getBoundingClientRect(), on = !title.closest("[data-off]"), wall = document.querySelector('[data-el="wall"]');
      const words = [...title.querySelectorAll("span")].map((e) => Number(getComputedStyle(e).opacity)), read = on && Math.min(Number(title.style.opacity || 1), ...words) > 0.9 && t.top > 60;
      const camera = getComputedStyle(rig).visibility === "visible";
      return { camera, dive: Number(rig.dataset.dive ?? 0), held: wall.style.transform.includes("matrix3d"), wide: wall.getBoundingClientRect().width / innerWidth, read, clicks: (() => { let n = 0; for (let x = 20; x < innerWidth; x += 30) for (let y = 90; y < innerHeight; y += 30) if (document.elementFromPoint(x, y)?.closest("[data-ratio]")) n++; return n; })(), glass: !!document.querySelector(".glass > canvas") };
    })) });
  }
  check(`${at}: no words can be read once there is a camera`, out.some((v) => v.camera) && out.every((v) => !v.camera || v.words === 0), out.filter((v) => v.camera && v.words).map((v) => v.a.toFixed(1)).join(" "));
  const inside = out.filter((v) => v.camera && v.dive > 0.2 && v.held);
  check(`${at}: on the way in the photos are on the screen on its back`, inside.length >= 3, out.map((v) => (v.camera ? (v.held ? "s" : "c") : "-")).join(""));
  check(`${at}: and take no click until the camera is gone`, out.every((v) => !v.camera || v.clicks === 0), out.filter((v) => v.camera).map((v) => v.clicks).join(" "));
  check(`${at}: then they are the page, with the heading whole`, out.filter((v) => !v.camera && !v.held && v.read).length >= 2, out.map((v) => (v.read ? "t" : "-")).join(""));
  check(`${at}: and then it is gone`, !out.at(-1).camera && !out.at(-1).glass);
  // Every strip of film slides for as long as it can be seen, and reaches past both sides of the window.
  const strips = [];
  for (let a = 1.7; a < 3.4; a += 0.1) {
    await look(after(a));
    strips.push(await page.evaluate(() => [...document.querySelectorAll('[data-el="wall"] > i:not([hidden])')].map((e) => { const b = e.getBoundingClientRect(); return { x: b.left, seen: b.bottom > 0 && b.top < innerHeight, short: b.left > 0 || b.right < innerWidth }; })));
  }
  const slid = strips.slice(1).flatMap((now, i) => now.flatMap((o, k) => (o.seen && strips[i][k].seen ? [Math.abs(o.x - strips[i][k].x) / (height * 0.1)] : [])));
  check(`${at}: every row of photos slides the whole time`, slid.length > 20 && Math.min(...slid) > 0.15, `${Math.min(...slid).toFixed(2)} to ${Math.max(...slid).toFixed(2)} px per px`);
  check(`${at}: and never runs out`, strips.flat().every((o) => !o.seen || !o.short));
  for (const [where, to] of [["on to the photos", after(2.3)], ["back to the top", 0]]) {
    await look(after(0.9));
    await look(to);
    const left = await page.evaluate(() => [document.querySelector(".glass > canvas") && "the 3D canvas", getComputedStyle(document.querySelector(".rig")).visibility === "visible" && "the camera", document.querySelector('[data-el="wall"]').style.transform && "a small wall"].filter(Boolean));
    if (to) check(`${at}: the photos take clicks there`, await page.evaluate(() => { let n = 0; for (let x = 20; x < innerWidth; x += 60) for (let y = 120; y < innerHeight; y += 60) if (document.elementFromPoint(x, y)?.closest("[data-ratio]")) n++; return n > 20; }));
    check(`${at}: a jump ${where} leaves nothing behind`, !left.length, left.join(", "));
  }
  await browser.close();
};
const sizes = process.argv[2] ? [process.argv[2].split("x").map(Number)] : [[1440, 860], [390, 760], [886, 655]];
await Promise.all(sizes.map(([w, h]) => one(w, h)));
finish();
