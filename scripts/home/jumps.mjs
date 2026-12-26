// Jumps, focus and slow or odd visits: each case is a bug this page once had. Eight cases run at the same time.
import { readdirSync, readFileSync } from "node:fs";
import { check, finish, open, sleep, URL_ } from "./open.mjs";

const LOGO = '[data-site-header] a[href$="#top"]';
const wide = { width: 1440, height: 860 };
const ready = async (page) => { await page.waitForSelector(".home[data-live]"); await sleep(2500); };
const y = (page) => page.evaluate(() => Math.round(scrollY));
const to = async (page, id, more = 0) => {
  await page.evaluate(([id, more]) => scrollTo(0, document.getElementById(id).getBoundingClientRect().top + scrollY + more * innerHeight), [id, more]);
  await sleep(1200);
};
const topOf = (page, id) => page.evaluate((id) => Math.round(document.getElementById(id).getBoundingClientRect().top), id);
const cases = {
  async "photos that are gone take no clicks"() {
    const { browser, page } = await open(wide);
    await ready(page);
    await to(page, "photos", 0.6);
    await page.locator(LOGO).click();
    await sleep(1500);
    const hits = await page.evaluate(() => {
      let n = 0;
      for (let x = 20; x < innerWidth; x += 40) for (let y = 100; y < innerHeight; y += 40) if (document.elementFromPoint(x, y)?.closest("[data-ratio]")) n++;
      return n;
    });
    await browser.close();
    return [hits === 0, `${hits} points covered`];
  },
  async "Tab goes on from the section a link leads to"() {
    const off = [];
    for (const id of ["projects", "candle", "contact", "certifications"]) {
      const { browser, page, engine } = await open({ ...wide, url: `${URL_}#${id}` });
      await ready(page);
      const landed = await topOf(page, id);
      await page.keyboard.press(engine === "webkit" ? "Alt+Tab" : "Tab");
      await sleep(700);
      const inside = await page.evaluate((id) => !!document.activeElement.closest(`[data-sheet="${id}"], [data-el="${id}"]`), id);
      if (!inside || (id !== "contact" && Math.abs(landed) > 4)) off.push(`${id} (landed ${landed}, focus on "${await page.evaluate(() => document.activeElement.textContent.trim().slice(0, 25))}")`);
      await browser.close();
    }
    return [!off.length, off.join(", ")];
  },
  async "the page stays put behind the menu"() {
    const { browser, page } = await open();
    await ready(page);
    await to(page, "candle");
    await page.locator('[aria-label="Open menu"]').click();
    await sleep(300);
    const before = await y(page);
    await page.mouse.move(200, 500);
    for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, -200); await sleep(60); }
    await sleep(500);
    const after = await y(page);
    await browser.close();
    return [before === after, `${before} -> ${after}`];
  },
  async "the header is the same one as on the other pages"() {
    const off = [];
    for (const size of [wide, { width: 1000, height: 700 }, { width: 390, height: 664 }]) for (const theme of ["dark", "light"]) {
      const { browser, page } = await open({ ...size, init: `localStorage.theme = "${theme}"` });
      // Legal is in no menu, so nothing in the header is marked as the current page there either.
      const look = async () => JSON.stringify(await page.evaluate(() => {
        const css = (e) => { const c = getComputedStyle(e), b = e.getBoundingClientRect(); return [e.tagName, b.x, b.y, b.width, b.height, c.fontFamily, c.fontSize, c.fontWeight, c.color, c.backgroundColor].join(); };
        return [getComputedStyle(document.body).fontFamily, getComputedStyle(document.body).backgroundColor, ...[...document.querySelectorAll("[data-site-header], [data-site-header] *")].map(css)];
      }));
      await ready(page);
      const home = await look();
      await page.goto(`${URL_}legal`);
      await sleep(1500);
      if (home !== (await look())) off.push(`${size.width} ${theme}`);
      await browser.close();
    }
    return [!off.length, off.join(", ")];
  },
  async "the logo goes back to the top, every time"() {
    const { browser, page } = await open(wide);
    await ready(page);
    const ends = [];
    for (const id of ["experience", "candle"]) {
      await to(page, id);
      await page.locator(LOGO).click();
      await sleep(1500);
      ends.push(await y(page));
    }
    await browser.close();
    return [ends.every((v) => v === 0), ends.join()];
  },
  async "a broken hash still opens the page"() {
    const { browser, page, errors } = await open({ url: `${URL_}#50%` });
    await sleep(3000);
    const live = await page.evaluate(() => !document.querySelector(".home").hasAttribute("data-plain"));
    await browser.close();
    return [live && !errors.length, errors.join(" | ").slice(0, 120)];
  },
  async "a browser without roundRect gets the plain page"() {
    const { browser, page } = await open({ init: () => { delete CanvasRenderingContext2D.prototype.roundRect; } });
    await sleep(3000);
    const plain = await page.evaluate(() => document.querySelector(".home").hasAttribute("data-plain"));
    await browser.close();
    return [plain];
  },
  async "pinch zoom is allowed on the stage"() {
    const { browser, page } = await open();
    const css = await page.evaluate(() => getComputedStyle(document.querySelector('[data-el="stage"]')).touchAction);
    await browser.close();
    return [css.includes("pinch-zoom"), css];
  },
  async "an engine that comes late leaves a reader alone"() {
    const { browser, page } = await open({ width: 390, height: 664, init: () => {
      // Holds the engine back: it waits for the fonts, and these take twelve seconds.
      const load = FontFaceSet.prototype.load, wait = window.setTimeout;
      FontFaceSet.prototype.load = function (...a) { return new Promise((done) => wait(done, 12000)).then(() => load.apply(this, a)); };
      window.setTimeout = (f, ms, ...a) => wait(f, ms === 3000 ? 12000 : ms, ...a);
    } });
    await page.waitForSelector(".home[data-plain]", { timeout: 11000 });
    await page.evaluate(() => document.getElementById("experience").scrollIntoView());
    const before = await topOf(page, "experience");
    await sleep(7000);
    const after = await topOf(page, "experience");
    await browser.close();
    return [Math.abs(after - before) < 5, `${before} -> ${after}`];
  },
  async "with reduced motion, the mouse over the ice costs nothing"() {
    const { browser, page, engine } = await open({ ...wide, reducedMotion: "reduce" });
    await ready(page);
    await page.evaluate(() => {
      const e = document.querySelector('[data-el="coffee-line"]');
      window.__at = 0;
      const top = document.getElementById("telogify").getBoundingClientRect().top + scrollY, end = document.getElementById("candle").getBoundingClientRect().top + scrollY;
      return (async () => {
        for (let q = top; q < end; q += innerHeight / 8) {
          scrollTo(0, q);
          await new Promise((done) => setTimeout(done, 60));
          if (!e.hasAttribute("data-off") && getComputedStyle(e).opacity > 0.9) return;
        }
      })();
    });
    await sleep(500);
    // Time spent in the page's own frames while the mouse moves.
    await page.evaluate(() => {
      window.__ms = [];
      const raf = window.requestAnimationFrame;
      window.requestAnimationFrame = (f) => raf((t) => { const a = performance.now(); f(t); window.__ms.push(performance.now() - a); });
    });
    for (let i = 0; i < 30; i++) { await page.mouse.move(400 + i * 12, 400); await sleep(20); }
    const ms = (await page.evaluate(() => window.__ms)).sort((a, b) => a - b), mid = ms[ms.length >> 1] ?? 0;
    const line = await page.evaluate(() => !document.querySelector('[data-el="coffee-line"]').hasAttribute("data-off"));
    await browser.close();
    return [line && mid < 6, `${engine}: median frame ${mid.toFixed(1)} ms of ${ms.length}`];
  },
  async "one canvas, however often reduced motion is switched"() {
    const { browser, page } = await open();
    await ready(page);
    for (const reducedMotion of ["reduce", "no-preference", "reduce", "no-preference"]) { await page.emulateMedia({ reducedMotion }); await sleep(1200); }
    await sleep(1500);
    const n = await page.evaluate(() => document.querySelectorAll('[data-el="deep"] canvas').length);
    await browser.close();
    return [n === 1, `${n} canvases`];
  },
  async "leaving before the 3D has loaded hands its context back"() {
    const { browser, page } = await open({ url: `${URL_}legal`, init: () => {
      window.__gl = [];
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...a) { const c = get.call(this, type, ...a); if (type === "webgl2" && c) window.__gl.push(c); return c; };
    } });
    // The 3D code never arrives.
    const three = readdirSync(".next/static/chunks").filter((f) => f.endsWith(".js") && readFileSync(`.next/static/chunks/${f}`, "utf8").includes("WebGLRenderer"));
    for (const f of three) await page.route(`**/${f}*`, () => {});
    await page.evaluate(() => document.querySelector("header a").click());
    await page.waitForSelector(".home[data-live]");
    await sleep(1500);
    const made = await page.evaluate(() => window.__gl.length);
    await page.goBack();
    await sleep(1500);
    const alive = await page.evaluate(() => window.__gl.filter((c) => !c.isContextLost()).length);
    await browser.close();
    return [three.length > 0 && alive === 0, `${made} made, ${alive} left`];
  },
  async "a window that only gets narrower is measured again"() {
    const { browser, page } = await open(wide);
    await ready(page);
    await page.setViewportSize({ width: 1100, height: 860 });
    await sleep(800);
    const [css, drawn] = await page.evaluate(() => { const c = document.querySelector('canvas[data-el="back"]'); return [c.clientWidth, Math.round(c.width / Math.min(2, devicePixelRatio))]; });
    await browser.close();
    return [Math.abs(css - 1100) < 20 && Math.abs(css - drawn) < 2, `${css} wide, drawn for ${drawn}`];
  },
  async "a sharper screen at the same size is drawn sharper"() {
    const { browser, page, engine } = await open(wide);
    // Only Chromium can change this while a page is open.
    if (engine !== "chromium") { await browser.close(); return [true, "Chromium only"]; }
    await ready(page);
    const cdp = await page.context().newCDPSession(page), width = () => page.evaluate(() => document.querySelector('canvas[data-el="back"]').width);
    const before = await width();
    await cdp.send("Emulation.setDeviceMetricsOverride", { ...wide, deviceScaleFactor: 2, mobile: false });
    await sleep(800);
    const after = await width();
    await browser.close();
    return [after === before * 2, `${before} -> ${after}`];
  },
  async "fonts that come late are measured again"() {
    const sizes = [];
    for (const late of [false, true]) {
      // From an empty page: any other one of the site would leave the fonts in the cache.
      const { browser, page } = await open({ url: "about:blank" });
      let held = 0;
      if (late) await page.route("**/*.woff2", async (r) => { held++; await sleep(5000); await r.continue().catch(() => {}); });
      await page.setViewportSize(wide);
      await page.goto(URL_, { waitUntil: "commit" });
      await page.waitForSelector(".home[data-live]");
      await sleep(late ? 8000 : 2500);
      if (late && !held) return [false, "no font was late"];
      sizes.push(await page.evaluate(() => [...document.querySelectorAll(".home h2, .home h2 *")].map((e) => getComputedStyle(e).fontSize).join() + document.querySelector('[data-el="track"]').offsetHeight));
      await browser.close();
    }
    return [sizes[0] === sizes[1], sizes[0] === sizes[1] ? "" : "sizes differ"];
  },
  async "the group on the keyboard is as wide as its word when fonts come late"() {
    const { browser, page } = await open({ url: "about:blank" });
    let held = 0;
    await page.route("**/*.woff2", async (r) => { held++; await sleep(5000); await r.continue().catch(() => {}); });
    await page.setViewportSize(wide);
    await page.goto(`${URL_}#skills`, { waitUntil: "commit" });
    await page.waitForSelector(".home[data-live]");
    await sleep(8000);
    const [box, word] = await page.evaluate(() => { const e = document.querySelector('[data-el="kind"]'); return [e, e.lastElementChild].map((o) => o.getBoundingClientRect().width); });
    await browser.close();
    return [held > 0 && word > 0 && Math.abs(box - word) < 1.5, `room for ${box.toFixed(1)}, word ${word.toFixed(1)}`];
  },
  async "the coffee headline is readable at a normal pace"() {
    const { browser, page } = await open(wide);
    await ready(page);
    await to(page, "telogify", 0.5);
    await page.mouse.move(700, 500);
    await page.evaluate(() => {
      const e = document.querySelector('[data-el="coffee-line"]'), box = e.firstElementChild;
      window.__seen = 0;
      let last = performance.now();
      const look = (now) => { if (!e.hasAttribute("data-off") && Math.max(...[e, box].map((o) => +(o.style.opacity || 0))) > 0.8) window.__seen += now - last; last = now; requestAnimationFrame(look); };
      requestAnimationFrame(look);
    });
    const end = await page.evaluate(() => document.getElementById("candle").getBoundingClientRect().top + scrollY);
    // Eight tenths of a screen per second.
    const from = await y(page), start = Date.now();
    for (let sent = from; sent < end;) {
      const due = from + ((Date.now() - start) / 1000) * 0.8 * 860;
      await page.mouse.wheel(0, due - sent);
      sent = due;
      await sleep(30);
    }
    const seen = Math.round(await page.evaluate(() => window.__seen));
    await browser.close();
    return [seen > 500, `${seen} ms`];
  },
  async "tapping the name plays no radio"() {
    const { browser, page } = await open({ width: 412, height: 839, hasTouch: true, init: () => {
      window.__plays = 0;
      HTMLMediaElement.prototype.play = () => { window.__plays++; return Promise.resolve(); };
    } });
    await ready(page);
    for (let i = 0; i < 3; i++) { await page.touchscreen.tap(200, 330); await sleep(120); }
    await sleep(300);
    const plays = await page.evaluate(() => window.__plays);
    await browser.close();
    return [plays === 0, `${plays} played`];
  },
  async "without 3D after a change of motion setting, the text is there"() {
    const { browser, page } = await open({ ...wide, init: () => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...a) { return type === "webgl2" && window.__no3d ? null : get.call(this, type, ...a); };
    } });
    await page.waitForSelector(".home[data-live]:not([data-flat])");
    await page.evaluate(() => { window.__no3d = true; });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await sleep(2500);
    const flat = await page.evaluate(() => document.querySelector(".home").hasAttribute("data-flat"));
    await browser.close();
    return [flat];
  },
  async "without 3D the opening line does not stay behind after a jump"() {
    const { browser, page } = await open({ ...wide, init: () => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...a) { return /webgl/.test(type) ? null : get.call(this, type, ...a); };
    } });
    await ready(page);
    const off = () => page.evaluate(() => document.querySelector('[data-el="hero"]').hasAttribute("data-off"));
    const before = await off();
    await to(page, "telogify");
    const after = await off();
    await browser.close();
    return [!before && after, `gone at the top: ${before}, at Telogify: ${after}`];
  },
  async "sheets already read are still there after a change of motion setting"() {
    const { browser, page } = await open(wide);
    await ready(page);
    const faded = () => page.evaluate(() => [...document.querySelectorAll("[data-sheet] > :first-child")].filter((e) => getComputedStyle(e).opacity < 0.5).length);
    await to(page, "certifications");
    const before = await faded();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await sleep(2500);
    await to(page, "projects", 0.3);
    const after = await faded();
    await browser.close();
    return [before > 0 && after === 0, `faded back: ${before} before, ${after} after`];
  },
  async "with reduced motion, keys come back up"() {
    const { browser, page } = await open({ ...wide, reducedMotion: "reduce", init: () => {
      addEventListener("DOMContentLoaded", () => document.head.append(Object.assign(document.createElement("style"), { textContent: ".snow { display: none; }" })));
    } });
    await ready(page);
    await to(page, "skills");
    const look = async () => (await page.screenshot()).toString("base64");
    const before = await look();
    await page.mouse.move(720, 560);
    await sleep(500);
    const held = await look();
    await page.mouse.move(720, 20);
    await sleep(500);
    const after = await look();
    await browser.close();
    return [held !== before && after === before, `pressed: ${held !== before}, back as it was: ${after === before}`];
  },
  async "photos that failed come back after turning the phone"() {
    const { browser, page } = await open({ width: 390, height: 844, url: `${URL_}legal` });
    const failed = new Set();
    await page.route("**/_next/image*", (r) => {
      const u = r.request().url();
      if (failed.has(u)) return r.continue();
      failed.add(u);
      return r.fulfill({ status: 504 });
    });
    await page.goto(URL_);
    await ready(page);
    await to(page, "photos", 0.6);
    await sleep(500);
    await page.setViewportSize({ width: 844, height: 390 });
    await sleep(500);
    await to(page, "photos", 0.6);
    // The server makes the sizes again, a few at a time.
    const count = () => page.evaluate(() => {
      const on = [...document.querySelectorAll("[data-ratio] img")].filter((i) => i.closest("[data-ratio]").offsetWidth && getComputedStyle(i.closest("[data-ratio]")).display !== "none");
      return [on.length, on.filter((i) => !i.naturalWidth && (i.complete || i.loading === "eager")).length];
    });
    let [all, broken] = [0, 1];
    for (let i = 0; i < 25 && broken; i++) { await sleep(1000); [all, broken] = await count(); }
    await browser.close();
    return [all > 0 && broken === 0, `${broken} of ${all} broken`];
  },
  async "3D that is taken away and given back keeps one context"() {
    const { browser, page } = await open({ ...wide, init: () => {
      window.__gl = [];
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...a) { const c = get.call(this, type, ...a); if (type === "webgl2" && c && !window.__gl.includes(c)) window.__gl.push(c); return c; };
    } });
    await page.waitForSelector(".home[data-live]:not([data-flat])");
    await page.evaluate(async () => {
      const x = window.__gl.at(-1).getExtension("WEBGL_lose_context");
      x.loseContext();
      await new Promise((done) => setTimeout(done, 500));
      x.restoreContext();
    });
    await sleep(500);
    await page.waitForSelector(".home[data-live]:not([data-flat])");
    const [made, alive] = await page.evaluate(() => [window.__gl.length, window.__gl.filter((c) => !c.isContextLost()).length]);
    await browser.close();
    return [made === 2 && alive === 1, `${made} made, ${alive} alive`];
  },
};

const only = process.argv[2], left = Object.entries(cases).filter(([name]) => !only || name.includes(only));
// Eight at a time: with every browser open at once, slow frames look like bugs.
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let next; (next = left.shift());) {
    const [name, run] = next;
    try {
      check(name, ...(await run()));
    } catch (e) {
      check(name, false, e.message.split("\n")[0]);
    }
  }
}));
finish();
