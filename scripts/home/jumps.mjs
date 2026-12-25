// Jumps, focus and slow or odd visits: each case is a bug this page once had. All cases run at the same time.
import { readdirSync, readFileSync } from "node:fs";
import { check, finish, open, sleep, URL_ } from "./open.mjs";

const wide = { width: 1440, height: 860 };
const ready = async (page) => { await page.waitForSelector(".home[data-live]"); await sleep(2500); };
const y = (page) => page.evaluate(() => Math.round(scrollY));
const to = async (page, id, more = 0) => {
  await page.evaluate(([id, more]) => scrollTo(0, document.getElementById(id).getBoundingClientRect().top + scrollY + more * innerHeight), [id, more]);
  await sleep(1200);
};
const topOf = (page, id) => page.evaluate((id) => Math.round(document.getElementById(id).getBoundingClientRect().top), id);
const pick = async (page, name) => {
  await page.locator('[aria-label="Open menu"]').focus();
  await page.keyboard.press("Enter");
  await sleep(300);
  await page.locator("#home-menu a", { hasText: name }).first().focus();
  await page.keyboard.press("Enter");
  await sleep(1300);
};

const cases = {
  async "photos that are gone take no clicks"() {
    const { browser, page } = await open(wide);
    await ready(page);
    await to(page, "photos", 0.6);
    await page.locator("[data-bar-logo]").click();
    await sleep(1500);
    const hits = await page.evaluate(() => {
      let n = 0;
      for (let x = 20; x < innerWidth; x += 40) for (let y = 100; y < innerHeight; y += 40) if (document.elementFromPoint(x, y)?.closest("[data-ratio]")) n++;
      return n;
    });
    await browser.close();
    return [hits === 0, `${hits} points covered`];
  },
  async "Tab goes on from the section picked in the menu"() {
    const { browser, page, engine } = await open(wide);
    await ready(page);
    const off = [];
    for (const [name, id] of [["Projects", "projects"], ["Candle", "candle"], ["Contact", "contact"], ["Certifications", "certifications"]]) {
      await pick(page, name);
      const landed = await topOf(page, id);
      await page.keyboard.press(engine === "webkit" ? "Alt+Tab" : "Tab");
      await sleep(700);
      const inside = await page.evaluate((id) => !!document.activeElement.closest(`[data-sheet="${id}"], [data-el="${id}"]`), id);
      if (!inside || (id !== "contact" && Math.abs(landed) > 4)) off.push(`${name} (landed ${landed}, focus on "${await page.evaluate(() => document.activeElement.textContent.trim().slice(0, 25))}")`);
    }
    await browser.close();
    return [!off.length, off.join(", ")];
  },
  async "the page stays put behind the menu"() {
    const { browser, page } = await open(wide);
    await ready(page);
    await to(page, "candle");
    await page.locator('[aria-label="Open menu"]').click();
    await sleep(300);
    const before = await y(page);
    await page.mouse.move(700, 500);
    for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, -200); await sleep(60); }
    await sleep(500);
    const after = await y(page);
    await browser.close();
    return [before === after, `${before} -> ${after}`];
  },
  async "the logo wins over a glide back up"() {
    const { browser, page } = await open(wide);
    await ready(page);
    await to(page, "experience");
    await page.mouse.move(700, 500);
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -120); await sleep(60); }
    await page.waitForSelector("[data-bar-up][data-on]", { state: "attached" });
    await page.evaluate(() => {
      document.querySelector("[data-back-up]").click();
      setTimeout(() => document.querySelector("[data-bar-logo]").click(), 60);
    });
    await sleep(2500);
    const end = await y(page);
    await browser.close();
    return [end === 0, `ended at ${end}`];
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
};

const only = process.argv[2];
await Promise.all(Object.entries(cases).filter(([name]) => !only || name.includes(only)).map(async ([name, run]) => {
  try {
    check(name, ...(await run()));
  } catch (e) {
    check(name, false, e.message.split("\n")[0]);
  }
}));
finish();
