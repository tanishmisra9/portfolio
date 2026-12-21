// Browser check for the home page build (components/home/BUILD.md): the bugs that only show in a real page.
// Needs a running site and Playwright (not a dependency, see scripts/perf/README.md). BASE, ENGINE=webkit optional.
import { createRequire } from "node:module";
const require = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url);
const { [process.env.ENGINE ?? "chromium"]: engine } = require("playwright");

const BASE = process.env.BASE ?? "http://localhost:3000";
const browser = await engine.launch();
let failures = 0;
const check = (name, ok, detail) => {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
};
const open = async (viewport = { width: 1440, height: 900 }) => {
  const context = await browser.newContext({ viewport });
  // Muted: headless WebKit plays the site's sounds on the real speakers.
  await context.route(/\.(mp3|wav|m4a)(\?|$)/, (r) => r.abort());
  await context.addInitScript(() => {
    window.phase = () => document.querySelector(".build-layer")?.dataset.phase;
    const raf = window.requestAnimationFrame.bind(window);
    Object.assign(window, { raf, frames: 0, stall: false });
    window.requestAnimationFrame = (f) => raf(function run(t) {
      if (window.stall) return raf(run);
      window.frames++;
      f(t);
    });
  });
  return context.newPage();
};

/** Interrupted at any moment of the opening, every cursor leaves and the loop stops. */
async function interrupted() {
  const stuck = [];
  await Promise.all([60, 130, 170, 210, 250, 600].map(async (ms) => {
    const page = await open();
    await page.addInitScript((ms) => {
      let from;
      const watch = (t) => {
        if (window.phase() === "opening") {
          from ??= t;
          if (t - from >= ms) return void window.dispatchEvent(new Event("keydown"));
        }
        window.raf(watch);
      };
      window.raf(watch);
    }, ms);
    await page.goto(BASE);
    await page.waitForFunction(() => window.phase() === "following");
    await page.waitForTimeout(5000);
    const [frames, painted] = await page.evaluate(async () => {
      const before = window.frames;
      await new Promise((r) => setTimeout(r, 500));
      const c = document.querySelector(".build-layer canvas");
      return [window.frames - before, c.getContext("2d").getImageData(0, 0, c.width, c.height).data.some(Boolean)];
    });
    if (frames || painted) stuck.push({ ms, frames, painted });
    await page.context().close();
  }));
  check("interrupting the opening leaves no cursor behind", !stuck.length, stuck);
}

/** Once the CSS failsafe has shown the page, a late script doesn't hide it again. */
async function lateScript() {
  const page = await open();
  await page.route(/_next\/static\/.*\.js/, async (r) => {
    await new Promise((x) => setTimeout(x, 7500));
    await r.continue();
  });
  await page.goto(BASE, { waitUntil: "commit" });
  const name = () => page.evaluate(() => +getComputedStyle(document.querySelector("[data-build=hero]")).opacity);
  await page.waitForTimeout(6900);
  const before = await name();
  let lowest = 1;
  await page.waitForFunction(() => window.phase() !== "waiting", null, { polling: 20 });
  for (let i = 0; i < 20; i++) {
    lowest = Math.min(lowest, await name());
    await page.waitForTimeout(40);
  }
  check("a late script doesn't hide the page again", before > 0.99 && lowest > 0.99, { before, lowest });
}

/** Past its time limit, a half-built card shows the rest without blinking what was already there. */
async function pastLimit() {
  const page = await open();
  await page.goto(BASE);
  await page.waitForFunction(() => window.phase() === "following");
  const r = await page.evaluate(async () => {
    const card = document.querySelector("#projects [data-build=card]");
    const title = card.querySelector("h3");
    const seen = (el) => {
      if (el.style.clipPath) return 0;
      let o = 1;
      for (let x = el; x; x = x.parentElement) o *= +getComputedStyle(x).opacity;
      return o;
    };
    // Below the reading line, so it builds at the normal pace, piece by piece.
    const at = (f) => scrollTo({ top: card.getBoundingClientRect().top + scrollY - innerHeight * f, behavior: "instant" });
    at(1.1); // first let what's above the card finish: unfinished pieces up there would rush everything
    await new Promise((r) => setTimeout(r, 1500));
    at(0.75);
    const start = performance.now();
    let halfBuilt = false;
    let lowest = 1;
    while (performance.now() - start < 6500) {
      await new Promise(window.raf);
      if (!halfBuilt && seen(title) > 0.99 && [...card.querySelectorAll("*")].some((e) => e.style.opacity === "0")) {
        halfBuilt = true;
        window.stall = true; // what a hidden tab does
        setTimeout(() => (window.stall = false), 3500);
      }
      if (halfBuilt) lowest = Math.min(lowest, seen(title));
    }
    return { halfBuilt, lowest, unfinished: [...card.querySelectorAll("*")].filter((e) => seen(e) < 0.2 && e.textContent.trim()).length };
  });
  check("a card past its limit doesn't blink", r.halfBuilt && r.lowest > 0.99 && !r.unfinished, r);
}

/**
 * Scroll at any speed and nothing is still unfinished once it's a quarter of the way down the screen (from the top
 * going down, from the bottom going up), nothing is given up on, and a jump is built at once.
 */
async function keepsUp() {
  const bad = [];
  const sizes = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
  for (const [size, viewport] of Object.entries(sizes)) {
    await Promise.all([600, 1600, 4000, -1600, 0].map(async (speed) => {
      const page = await open(viewport);
      await page.goto(BASE);
      await page.waitForFunction(() => window.phase() === "following", null, { timeout: 20000 });
      const r = await page.evaluate(async (speed) => {
        const els = [...document.querySelectorAll("main [data-build] :is(h1,h2,h3,h4,p,li,a,button), main [data-build]:is(h2,p)")];
        const ready = (el) => {
          let o = 1;
          for (let x = el; x && x !== document.body; x = x.parentElement) {
            if (x.style.clipPath) return false;
            o *= +getComputedStyle(x).opacity;
          }
          return o > 0.9;
        };
        const late = new Set();
        const look = (up) => {
          for (const el of els) {
            const b = el.getBoundingClientRect();
            const past = up ? b.bottom > innerHeight * 0.75 && b.top < innerHeight - 20 : b.top < innerHeight * 0.25 && b.bottom > 90;
            if (b.width && past && !ready(el)) late.add(el.textContent.trim().slice(0, 24));
          }
        };
        const frame = () => new Promise(window.raf);
        const max = () => document.documentElement.scrollHeight - innerHeight;
        if (speed === 0) {
          // Jumps: given 0.45s, everything on screen is there.
          for (const y of [max() * 0.4, max(), max() * 0.7]) {
            scrollTo({ top: y, behavior: "instant" });
            await new Promise((r) => setTimeout(r, 450));
            for (const el of els) {
              const b = el.getBoundingClientRect();
              if (b.width && b.top < innerHeight - 70 && b.bottom > 90 && !ready(el)) late.add(el.textContent.trim().slice(0, 24));
            }
          }
        } else {
          const up = speed < 0;
          if (up) {
            scrollTo({ top: max(), behavior: "instant" });
            await new Promise((r) => setTimeout(r, 1500));
          }
          let last = await frame();
          let y = scrollY;
          while (up ? y > 0 : y < max()) {
            const now = await frame();
            y += (speed * Math.min(now - last, 50)) / 1000;
            last = now;
            scrollTo({ top: y, behavior: "instant" });
            await new Promise((r) => setTimeout(r)); // after the engine's frame
            look(up);
          }
        }
        // Left alone, it finishes what's there and goes back to sleep.
        await new Promise((r) => setTimeout(r, 4000));
        const before = window.frames;
        await new Promise((r) => setTimeout(r, 500));
        const c = document.querySelector(".build-layer canvas");
        const awake = window.frames - before;
        const painted = c.getContext("2d").getImageData(0, 0, c.width, c.height).data.some(Boolean);
        return { late: [...late], popped: +(c.dataset.popped ?? 0), awake, painted };
      }, speed);
      if (r.late.length || r.popped || r.awake || r.painted)
        bad.push({ size, speed, late: r.late.length, first: r.late.slice(0, 4), popped: r.popped, awake: r.awake, painted: r.painted });
      await page.context().close();
    }));
  }
  check("keeps up with any scroll speed", !bad.length, bad);
}

/** Reached by a link from a page that was scrolled down, the opening still plays. */
async function fromScrolledPage() {
  const page = await open();
  await page.goto(`${BASE}/privacy`);
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    document.querySelector("main").style.minHeight = "3000px";
    scrollTo(0, 1200);
  });
  await page.waitForTimeout(300);
  const from = await page.evaluate(() => {
    window.phases = [];
    const watch = () => {
      const p = window.phase();
      if (p && window.phases.at(-1)?.[0] !== p) window.phases.push([p, Math.round(performance.now())]);
      window.raf(watch);
    };
    watch();
    const y = scrollY;
    document.querySelector('[data-site-header] a').click();
    return y;
  });
  await page.waitForFunction(() => location.pathname === "/");
  await page.waitForTimeout(3500);
  const phases = await page.evaluate(() => window.phases);
  const at = (p) => phases.find((x) => x[0] === p)?.[1];
  check("the opening plays when arriving from a scrolled page", from > 1000 && at("following") - at("opening") > 800, { from, phases });
}

const only = process.argv[2]; // e.g. `npm run check:build fromScrolledPage`
const run = (...fs) => Promise.all(fs.filter((f) => !only || f.name === only).map((f) => f()));
await run(interrupted, lateScript);
await run(pastLimit, fromScrolledPage);
await run(keepsUp);
await browser.close();
if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall home page build checks passed");
