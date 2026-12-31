// The sound of the home page: starts with the first press and not before, follows the scroll, dies away at rest, never bursts.
import { check, finish, open, sleep } from "./open.mjs";

/** Listens to what goes to the speakers, just before `open.mjs` turns it down. */
const listen = () => {
  const w = (window.__ear = { contexts: 0, hits: 0, log: [] }), connect = AudioNode.prototype.connect, start = AudioBufferSourceNode.prototype.start;
  const Base = window.AudioContext, ears = [];
  window.AudioContext = class extends Base { constructor(...a) { const from = performance.now(); super(...a); w.opening = performance.now() - from; w.contexts++; w.last = this; } };
  AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop) w.hits++; return start.apply(this, a); };
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to === this.context.destination) {
      const ear = this.context.createAnalyser();
      ear.fftSize = 2048;
      connect.call(this, ear);
      ears.push(ear);
    }
    return connect.call(this, to, ...rest);
  };
  // Playwright's own calls count as presses. Only real ones may.
  let pressed = false;
  for (const n of ["pointerup", "keydown"]) addEventListener(n, () => (pressed = true), { capture: true });
  Object.defineProperty(navigator, "userActivation", { value: { get hasBeenActive() { return pressed; } } });
  const x = new Float32Array(2048);
  setInterval(() => {
    let peak = 0;
    for (const ear of ears) { ear.getFloatTimeDomainData(x); for (const v of x) peak = Math.max(peak, Math.abs(v)); }
    w.log.push([scrollY, peak, w.hits]);
  }, 30);
};
const ready = async (page, flat = false) => { await page.waitForSelector(flat ? ".home[data-live]" : ".home[data-live]:not([data-flat])"); await sleep(flat ? 1500 : 800); };
const ear = (page) => page.evaluate(() => ({ contexts: window.__ear.contexts, hits: window.__ear.hits, state: window.__ear.last?.state ?? "none", now: Math.max(0, ...window.__ear.log.slice(-10).map((o) => o[1])) }));
const stops = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll("[data-stop], [data-sheet]")].map((e) => [e.dataset.stop ?? e.dataset.sheet, e.getBoundingClientRect().top + scrollY])));
/** Where the car turns, in the middle of the F1 part. */
const car = (at) => at.telogify - 1.5 * 860;
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
const wheel = async (page, by, times) => { for (let i = 0; i < times; i++) { await page.mouse.wheel(0, by); await sleep(30); } };
const heard = async (page) => { for (let i = 0; i < 40 && (await ear(page)).state !== "running"; i++) await sleep(100); await sleep(1500); };
const wide = { width: 1440, height: 860, init: listen };

const cases = {
  async "the whole way down"() {
    const { browser, page, errors } = await open(wide);
    await ready(page);
    await page.mouse.move(720, 500);
    await wheel(page, 100, 12);
    const before = await ear(page);
    check("nothing before the first press", before.contexts === 0 && before.now === 0, JSON.stringify(before));
    check("no sound button", (await page.locator('[aria-label="Sound"]').count()) === 0);
    await page.evaluate(() => scrollTo(0, 0));
    await page.mouse.click(720, 700);
    await heard(page);
    check("a click starts it", (await ear(page)).state === "running");
    await page.evaluate(() => (window.__ear.log.length = 0));
    const at = await stops(page), end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    await wheel(page, 100, Math.ceil(end / 100) + 5);
    const log = await page.evaluate(() => window.__ear.log), names = Object.entries(at).sort((a, b) => a[1] - b[1]).filter(([name]) => name !== "contact");
    // The bell of the contact lines rings a little before their stop.
    check("heard: contact", Math.max(...log.filter(([y]) => y > end - 430).map((o) => o[1])) > 0.01);
    for (const [i, [name, from]] of names.entries()) {
      // The sheets slide over in silence.
      if (name === "projects" || name === "journey") continue;
      const part = log.filter(([y]) => y >= from && y < (names[i + 1]?.[1] ?? Infinity)), peak = Math.max(0, ...part.map((o) => o[1]));
      check(`heard: ${name}`, peak > 0.01, peak.toFixed(3));
    }
    if (process.env.VERBOSE) for (let i = 0; i < end; i += 430) {
      const part = log.filter(([y]) => y >= i && y < i + 430);
      if (part.length) console.log((i / 860).toFixed(1).padStart(6), names.filter((n) => n[1] <= i + 5).at(-1)?.[0].padEnd(15), "peak", Math.max(...part.map((o) => o[1])).toFixed(3), "steady", middle(part.map((o) => o[1])).toFixed(3), "sounds", part.at(-1)[2] - part[0][2]);
    }
    const running = middle(log.filter(([y]) => Math.abs(y - car(at)) < 300).map((o) => o[1]));
    check("the car is heard", running > 0.01, running.toFixed(3));
    const top = Math.max(...log.map((o) => o[1]));
    check("never distorts", top < 0.95, top.toFixed(2));
    await page.evaluate((y) => scrollTo(0, y), car(at) - 300);
    await wheel(page, 40, 10);
    await sleep(6000);
    const rest = await ear(page);
    check("the car idles at rest", rest.now > 0.003 && rest.now < running, `${rest.now.toFixed(4)}, running ${running.toFixed(4)}`);
    await page.evaluate((y) => scrollTo(0, y), at.telogify);
    await wheel(page, 40, 5);
    await sleep(6000);
    const still = await ear(page);
    check("silent at rest away from the car", still.now < 0.003, still.now.toFixed(4));
    await page.evaluate((y) => scrollTo(0, y), at.candle);
    await sleep(8000);
    await page.evaluate(() => (window.__ear.log.length = 0));
    await sleep(4000);
    const flame = await page.evaluate(() => window.__ear.log.map((o) => o[1]));
    check("the candle goes on crackling, softly", middle(flame) > 0.0005 && Math.max(...flame) < 0.1, `steady ${middle(flame).toFixed(4)}, loudest ${Math.max(...flame).toFixed(4)}`);
    const a = await ear(page);
    await page.evaluate((y) => scrollTo(0, y), at.photos + 400);
    await sleep(700);
    const b = await ear(page);
    check("a jump sets off no burst", b.hits - a.hits <= 2, `${b.hits - a.hits} sounds`);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await sleep(2500);
    check("still there after a change of motion setting", (await ear(page)).state === "running");
    check("no console errors", !errors.length, errors.join(" | "));
    await browser.close();
  },
  async "poking the pool is heard"() {
    const { browser, page } = await open(wide);
    await ready(page);
    await page.mouse.click(5, 500);
    await heard(page);
    await page.evaluate(() => scrollTo(0, 0.42 * innerHeight));
    await sleep(5000);
    const before = await ear(page);
    await page.evaluate(() => (window.__ear.log.length = 0));
    for (let i = 0; i < 30; i++) { await page.mouse.move(520 + (i % 10) * 40, 440); await sleep(40); }
    await page.mouse.down();
    await page.mouse.up();
    await sleep(600);
    const after = await ear(page), peak = Math.max(...(await page.evaluate(() => window.__ear.log.map((o) => o[1]))));
    check("poking the pool is heard", before.now < 0.003 && peak > 0.02 && after.hits - before.hits >= 2, `before ${before.now.toFixed(4)}, peak ${peak.toFixed(3)}, ${after.hits - before.hits} knocks`);
    await browser.close();
  },
  async "clicks are heard all the way down"() {
    const { browser, page } = await open(wide);
    await ready(page);
    await page.mouse.click(5, 500);
    await heard(page);
    const at = await stops(page), silent = [];
    // The photos last: they reach the edge, so the click there opens one.
    for (const name of ["telogify", "candle", "toyota", "journey", "photos"]) {
      await page.evaluate((y) => scrollTo(0, y), at[name]);
      await sleep(2500);
      const before = (await ear(page)).hits;
      // The left margin: nothing to press there, above the photos.
      await page.mouse.click(8, 500);
      await sleep(250);
      if ((await ear(page)).hits === before) silent.push(name);
    }
    check("clicks are heard all the way down", !silent.length, `silent at ${silent.join(", ")}`);
    await browser.close();
  },
  async "a tap and a key"() {
    const phone = await open({ width: 390, height: 664, hasTouch: true, init: listen });
    await ready(phone.page);
    await phone.page.touchscreen.tap(200, 500);
    await heard(phone.page);
    check("a tap starts it", (await ear(phone.page)).state === "running");
    await phone.browser.close();
    const { browser, page } = await open(wide);
    await ready(page);
    await page.keyboard.press("ArrowDown");
    await heard(page);
    check("a key starts it", (await ear(page)).state === "running");
    await browser.close();
  },
  async "without 3D there is no car to hear"() {
    const { browser, page } = await open({ ...wide, init: `(${listen})(); { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return /webgl/.test(kind) ? null : get.call(this, kind, ...a); }; }` });
    await ready(page, true);
    await page.mouse.click(720, 700);
    await heard(page);
    const at = await stops(page);
    await page.evaluate((y) => scrollTo(0, y), car(at) - 300);
    await sleep(2500);
    await page.evaluate(() => (window.__ear.log.length = 0));
    await wheel(page, 30, 20);
    const peak = middle(await page.evaluate(() => window.__ear.log.map((o) => o[1])));
    check("without 3D there is no car to hear", peak < 0.003, peak.toFixed(4));
    await browser.close();
  },
  async "making the sounds does not hold up the page"() {
    const { browser, page, engine } = await open(wide);
    if (engine === "chromium") {
      await ready(page);
      await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await sleep(1000);
      await page.evaluate(() => { window.__long = []; new PerformanceObserver((l) => window.__long.push(...l.getEntries().map((e) => Math.round(e.duration)))).observe({ type: "longtask" }); });
      const longest = async (press) => {
        await page.evaluate(() => (window.__long.length = 0));
        await press();
        await sleep(3000);
        return Math.max(0, ...(await page.evaluate(() => window.__long)));
      };
      const first = await longest(() => page.mouse.click(720, 700)), later = await longest(() => page.mouse.click(720, 700));
      // Opening the audio takes the browser a moment, once, and has to happen inside the click.
      const opening = Math.round(await page.evaluate(() => window.__ear.opening));
      check("making the sounds does not hold up the page", first - opening < Math.max(50, later + 50), `longest at 4x slower: ${first} ms, ${opening} of it the browser opening the audio; a later click ${later} ms`);
    }
    await browser.close();
  },
};
// Alone, because the others slow the computer down.
const { "making the sounds does not hold up the page": alone, ...rest } = cases;
await alone();
await Promise.all(Object.values(rest).map((run) => run()));
finish();
