// Leaves the page and returns ten times inside the site, then counts what is still alive on the other page.
import { check, finish, open, sleep, URL_ } from "./open.mjs";

const spy = () => {
  const live = [], w = (window.__alive = { frames: 0, timers: 0, observers: 0, contexts: [], audio: [], listeners: live });
  const { addEventListener: add, removeEventListener: remove } = EventTarget.prototype;
  const wide = (t) => t === window || t === document || t === document.documentElement || t === document.body || t instanceof MediaQueryList;
  const same = (a, b) => a.target === b.target && a.name === b.name && a.f === b.f && a.capture === b.capture;
  const drop = (x) => { const i = live.findIndex((y) => same(x, y)); if (i >= 0) live.splice(i, 1); };
  EventTarget.prototype.addEventListener = function (name, f, o) {
    const target = this ?? window, x = { target, name, f, capture: !!(o === true || o?.capture) };
    if (f && wide(target) && !live.some((y) => same(x, y))) {
      live.push(x);
      if (o?.signal) add.call(o.signal, "abort", () => drop(x));
    }
    return add.call(target, name, f, o);
  };
  EventTarget.prototype.removeEventListener = function (name, f, o) {
    drop({ target: this ?? window, name, f, capture: !!(o === true || o?.capture) });
    return remove.call(this ?? window, name, f, o);
  };
  const raf = window.requestAnimationFrame, every = window.setInterval, clear = window.clearInterval;
  window.requestAnimationFrame = (f) => (w.frames++, raf(f));
  window.setInterval = (...a) => (w.timers++, every(...a));
  window.clearInterval = (id) => { if (id) w.timers--; clear(id); };
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const c = get.call(this, kind, ...rest);
    if (c && /webgl/.test(kind) && !w.contexts.includes(c)) w.contexts.push(c);
    return c;
  };
  const Audio = window.AudioContext;
  window.AudioContext = class extends Audio { constructor(...a) { super(...a); w.audio.push(this); } };
  for (const name of ["ResizeObserver", "MutationObserver"]) {
    const Base = window[name];
    window[name] = class extends Base {
      observe(...a) { if (!this.on) w.observers++; this.on = true; return super.observe(...a); }
      disconnect() { if (this.on) w.observers--; this.on = false; return super.disconnect(); }
    };
  }
};
const { browser, page, errors } = await open({ width: 1200, height: 800, url: new URL("/legal", URL_).href, init: spy });
await sleep(1500);
const alive = () => page.evaluate(async () => {
  const w = window.__alive;
  w.frames = 0;
  await new Promise((done) => setTimeout(done, 1000));
  return { listeners: w.listeners.length, frames: w.frames, timers: w.timers, observers: w.observers, contexts: w.contexts.filter((c) => !c.isContextLost()).length, opened: w.contexts.length, audio: w.audio.filter((a) => a.state !== "closed").length, heard: w.audio.length };
});
let first;
for (let i = 0; i < 10; i++) {
  await page.evaluate(() => window.next.router.push("/"));
  await page.waitForSelector(".home[data-live]");
  // Sometimes leave before the 3D has loaded, sometimes long after.
  await sleep([2500, 0, 300, 900][i % 4]);
  // The first press starts the sound.
  if (i % 2 === 0) await page.mouse.click(600, 700);
  for (const y of [900, 3600, 7000, 9000]) {
    await page.evaluate((y) => scrollTo(0, y), y);
    await sleep(120);
  }
  await page.evaluate(() => window.next.router.push("/legal"));
  await page.waitForSelector(".home", { state: "detached" });
  await sleep(600);
  first ??= await alive();
}
// The page landed on has a short fade of its own.
await sleep(1500);
const last = await alive();
check("the visits really used 3D and sound", last.opened >= 5 && last.heard >= 3, JSON.stringify(last));
for (const k of ["listeners", "timers", "observers"]) check(`${k}: no more after ten visits than after one`, last[k] <= first[k], `${first[k]} -> ${last[k]}`);
for (const k of ["frames", "contexts", "audio"]) check(`${k}: none left`, last[k] === 0, last[k]);
check("no console errors", !errors.length, errors.join(" | "));
await browser.close();
finish();
