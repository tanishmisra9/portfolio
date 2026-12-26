// The menu has no background. Measures that every word and icon in it can be read, over the whole home page and on the
// other pages, in both modes: the contrast of each letter's own pixels with what is behind them.
//
// Each stop is photographed twice on a stopped clock, with the words and without. Which pixels are letters is known from
// the first stop, a plain page, so a word that has vanished still counts, and fails.
import sharp from "sharp";
import { check, finish, open, sleep, URL_ } from "./open.mjs";

/** WCAG asks 3 for icons and large text, 4.5 for small text. Pictures move: a part of a word may dip below 3, no more. */
const LEAST = 3, PART = 0.25;
/** Screens between two stops on the home page. */
const STEP = Number(process.env.STEP ?? 0.4);
const light = (r, g, b) => [r, g, b].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const init = (theme) => `localStorage.theme = "${theme}";
  const raf = requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => raf(function wait(t) { window.held ? raf(wait) : f(t); });
  addEventListener("DOMContentLoaded", () => {
    const css = document.createElement("style");
    css.textContent = ".snow { display: none } .hide [data-site-header] :is(a, button) > * { visibility: hidden } .hide [data-site-header] :is(a, button) { background: none !important }";
    document.head.append(css);
  });`;

async function run([theme, width, height, paths]) {
  const { browser, page } = await open({ width, height, init: init(theme), url: URL_ });
  const where = `${theme} ${width}x${height}`;
  await page.waitForSelector(".home[data-live]");
  await sleep(2000);
  const items = await page.evaluate(() => [...document.querySelectorAll("[data-site-header] :is(a, button)")].map((e) => {
    const b = e.getBoundingClientRect();
    return { name: e.textContent.trim() || e.ariaLabel, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
  }).filter((o) => o.w));
  const clip = { x: 0, y: 0, width, height: 82 };
  const raw = async () => (await sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer({ resolveWithObject: true })).data;
  const both = async () => {
    await page.evaluate(() => (window.held = true));
    const on = await raw();
    await page.evaluate(() => document.documentElement.classList.add("hide"));
    const off = await raw();
    await page.evaluate(() => { document.documentElement.classList.remove("hide"); window.held = false; });
    return [on, off];
  };
  const ratio = (a, b, i) => { const x = light(a[i], a[i + 1], a[i + 2]), y = light(b[i], b[i + 1], b[i + 2]); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const [on, off] = await both();
  for (const o of items) {
    o.pixels = [];
    for (let y = o.y; y < o.y + o.h; y++) for (let x = o.x; x < o.x + o.w; x++) if (ratio(on, off, (y * width + x) * 3) > 9) o.pixels.push((y * width + x) * 3);
    if (o.pixels.length < 8) check(`${where}: found the letters of "${o.name}"`, false, o.pixels.length);
  }
  const bad = [];
  let stops = 0, worst = [99, ""];
  const grade = async (at) => {
    const [a, b] = await both();
    stops++;
    for (const o of items) {
      // A browser may draw them a pixel higher or lower once the page has moved.
      const all = o.pixels.map((i) => Math.max(...[0, -3 * width, 3 * width].map((d) => ratio(a, b, i + d)))).sort((x, y) => x - y), low = all[Math.floor(all.length * PART)];
      if (low < worst[0]) worst = [low, `${o.name} at ${at}`];
      if (low < LEAST) bad.push(`${at} ${o.name} ${low.toFixed(1)}`);
    }
  };
  if (process.env.BREAK) await page.addStyleTag({ content: "[data-site-header] :is(a, button) { color: var(--fg) !important } [data-site-header] [data-split] > span { background: none !important; color: inherit !important } html:not(.dark) [data-site-header] :is([data-light], [data-split]) { --fg: #1c1c1a !important }" });
  const end = await page.evaluate(() => (document.documentElement.scrollHeight - innerHeight) / innerHeight);
  for (let r = 0; r <= end; r += STEP) {
    await page.evaluate((r) => scrollTo(0, r * innerHeight), r);
    await sleep(320);
    await grade(r.toFixed(1));
  }
  for (const path of paths) {
    await page.goto(new URL(path, URL_).href, { waitUntil: "load" });
    await sleep(900);
    for (let i = 0; i < 9; i++) {
      await page.evaluate((i) => scrollTo(0, i * innerHeight * 0.55), i);
      await sleep(450);
      await grade(`${path} ${(i * 0.55).toFixed(1)}`);
    }
  }
  await browser.close();
  check(`${where}: the menu can be read at every one of ${stops} stops`, !bad.length && stops > 40, bad.length ? `${bad.length} below ${LEAST}: ${bad.slice(0, 40).join(", ")}` : `lowest ${worst[0].toFixed(1)}, ${worst[1]}`);
}
const paths = ["/thoughts", "/thoughts/candle-v2", "/photos", "/quotes", "/f1", "/changelog"];
await Promise.all([["dark", 1440, 860, paths], ["light", 1440, 860, paths], ["dark", 390, 664, ["/photos"]], ["light", 390, 664, ["/photos"]]].map(run));
finish();
