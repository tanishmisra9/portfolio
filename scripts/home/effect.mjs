// Every scroll must show something. Two pages run on the same clock and scroll the same way, one of them a step behind, so
// whatever differs between them came from the scroll and not from things that move by themselves. A step only counts if the
// page also looks different from the step before.
import sharp from "sharp";
import { check, finish, open, sleep } from "./open.mjs";

/** Pixels per step, frames per step, and the smallest share of the page that has to change visibly, per thousand. */
const STEP = 50, FRAMES = 24, LEAST = 3;
const sizes = { desktop: { width: 1440, height: 860 }, phone: { width: 390, height: 664 } };
const [only, verbose] = [process.argv[2], process.env.VERBOSE];

/** Once `window.hold` is set, frames come only from `run()`, a sixtieth of a second apart. */
const clock = () => {
  let seed = 1;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const real = window.requestAnimationFrame.bind(window), cancel = window.cancelAnimationFrame.bind(window), waiting = new Map();
  let id = 1e6, now = 0;
  window.requestAnimationFrame = (f) => (window.hold ? (waiting.set(++id, f), id) : real((t) => { if (window.hold) waiting.set(++id, f); else f(t); }));
  window.cancelAnimationFrame = (i) => { waiting.delete(i); cancel(i); };
  window.run = (y, frames) => {
    scrollTo({ top: y, behavior: "instant" });
    window.dispatchEvent(new Event("scroll"));
    now ||= performance.now();
    for (let i = 0; i < frames; i++) {
      now += 1000 / 60;
      const list = [...waiting.values()];
      waiting.clear();
      for (const f of list) f(now);
    }
  };
};

const WIDE = 480;
const look = async (page) => {
  const { data } = await sharp(await page.screenshot({ type: "png", animations: "allow" })).resize({ width: WIDE }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return data;
};
const differ = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.length; i += 3) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 6) n++;
  return (n * 3000) / a.length;
};

/** `slow`: only from Telogify's figures to the coffee, with three seconds after each step. Falling ice hides an idle scroll. */
async function sweep(size, up, slow) {
  const pages = await Promise.all([0, 1].map(async () => {
    const { browser, page } = await open({ ...size, init: clock });
    await page.waitForSelector(".home[data-live]:not([data-flat])");
    // The snow falls by itself, whatever the scroll does.
    await page.addStyleTag({ content: ".snow{display:none!important}" });
    const long = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    // Photos load on the way, so all of them are fetched first.
    await page.evaluate((y) => scrollTo(0, y), long);
    await sleep(6000);
    if (!up) await page.evaluate(() => scrollTo(0, 0));
    await sleep(1500);
    await page.evaluate(() => { window.hold = true; });
    await sleep(100);
    return { browser, page, long };
  }));
    const names = await pages[0].page.evaluate(() => [...document.querySelectorAll("[data-stop]")].map((e) => [e.dataset.stop, e.getBoundingClientRect().top + scrollY]).sort((a, b) => a[1] - b[1]));
  const place = Object.fromEntries(names), low = slow ? Math.round(place.telogify + size.height) : 0, high = slow ? low + Math.round(2.4 * size.height) : pages[0].long;
  const at = (i) => (up ? high - i * STEP : low + i * STEP), frames = slow ? 180 : FRAMES, rows = [];
  let before = null;
  for (let i = 0; i <= Math.floor((high - low) / STEP); i++) {
    const [ahead, behind] = await Promise.all(pages.map(async ({ page }, k) => {
      await page.evaluate(([y, n]) => window.run(y, n), [at(Math.max(0, i - k)), frames]);
      return look(page);
    }));
    if (before) rows.push({ y: at(i), n: Math.min(differ(ahead, behind), differ(ahead, before)) });
    before = ahead;
  }
  await Promise.all(pages.map((p) => p.browser.close()));
  const where = (y) => { const near = names.filter((n) => n[1] <= y + 5).pop() ?? ["top", 0]; return `${near[0]} +${((y - near[1]) / size.height).toFixed(2)}`; };
  if (verbose) for (const o of rows) console.log(`${(o.y / size.height).toFixed(2).padStart(6)}  ${where(o.y).padEnd(22)} ${o.n.toFixed(1).padStart(6)} ${"#".repeat(Math.min(60, Math.ceil(o.n / 4)))}`);
  if (!(rows.length > 20)) return [`only ${rows.length} steps were looked at`];
  const idle = [];
  for (const o of rows) {
    if (o.n >= LEAST) continue;
    const last = idle.at(-1);
    if (last && Math.abs(last.end - o.y) <= STEP) { last.end = o.y; last.px += STEP; } else idle.push({ from: o.y, end: o.y, px: STEP });
  }
  return idle.map((o) => `${o.px} px at ${where(o.from)}`);
}

const jobs = Object.entries(sizes).flatMap(([name, size]) => [[false], [true], [false, true]].map(([up, slow]) => [`${name}, ${slow ? "slowly" : up ? "up" : "down"}`, size, up, slow])).filter(([n]) => !only || n.includes(only));
const done = await Promise.all(jobs.map(async ([name, ...how]) => [name, await sweep(...how)]));
for (const [name, idle] of done) check(`${name}: every scroll shows something`, !idle.length, idle.join("; "));
finish();
