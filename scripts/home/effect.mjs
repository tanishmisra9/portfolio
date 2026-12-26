// The rule of this page: no scroll without an effect. Grades every bit of it. See "No scroll without an effect" in the README.
//
// Two pages run on one made-up clock and scroll the same way, the second one a step behind. Whatever differs between them
// came from the scroll, not from things that move by themselves. A step also has to look different from the one before.
// The control run keeps both pages in step: if they do not look identical there, the clock leaks and no grade counts.
import sharp from "sharp";
import { check, finish, open, sleep } from "./open.mjs";

/** Pixels per step: half a notch of a mouse wheel. */
const STEP = 50;
/** Share of the page that has to change, per thousand: with every step, and at least once in any three. */
const LEAST = 3, CLEAR = 10;
/** Browsers at the same time, two pages each. */
const AT_ONCE = Number(process.env.AT_ONCE ?? 5);

const desktop = { width: 1440, height: 860 }, phone = { width: 390, height: 664 };
/** `frames`: sixtieths of a second per step. `part`: which screens, counted from Telogify. */
const down = { path: (n) => Array.from({ length: n }, (_, i) => i), frames: 24 };
const up = { ...down, path: (n) => down.path(n).reverse() };
// Falling ice hides an idle scroll, so here each step waits until it lies still.
const slowly = { ...down, frames: 180, part: [1, 3.4] };
const quickly = { ...down, frames: 4 };
// Three steps on, two back: the coffee and the ice behave differently after a turn.
const turning = { frames: 24, part: [1, 5], path: (n) => Array.from({ length: (n - 3) * 5 }, (_, i) => Math.floor(i / 5) + [0, 1, 2, 3, 2][i % 5]) };
const light = { init: () => { localStorage.theme = "light"; } };
const flat = { flat: true, init: () => {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : get.call(this, kind, ...rest); };
} };
const cases = {
  "control, desktop": { size: desktop, ...down, control: true },
  "control, phone": { size: phone, ...down, control: true },
  "desktop, down": { size: desktop, ...down },
  "desktop, up": { size: desktop, ...up },
  "desktop, slowly": { size: desktop, ...slowly },
  "desktop, quickly": { size: desktop, ...quickly },
  "desktop, turning around": { size: desktop, ...turning },
  "desktop, light": { size: desktop, ...down, ...light },
  "desktop, without 3D": { size: desktop, ...down, ...flat },
  "phone, down": { size: phone, ...down },
  "phone, up": { size: phone, ...up },
  "phone, slowly": { size: phone, ...slowly },
  "phone, turning around": { size: phone, ...turning },
  "phone, without 3D": { size: phone, ...down, ...flat },
};

/** From the moment the engine exists, time passes only in `run()`, a sixtieth of a second per frame. */
const clock = () => {
  const raf = window.requestAnimationFrame.bind(window), stop = window.cancelAnimationFrame.bind(window), real = performance.now.bind(performance);
  const waiting = new Map();
  let id = 1e6, now = 1e7, held = false;
  const hold = () => (held ||= !!document.querySelector(".home[data-live]"));
  performance.now = () => (hold() ? now : real());
  window.requestAnimationFrame = (f) => {
    if (hold()) return waiting.set(++id, f), id;
    return raf((t) => (hold() ? waiting.set(++id, f) : f(t)));
  };
  window.cancelAnimationFrame = (i) => { waiting.delete(i); stop(i); };
  // The word that changes in the keyboard's heading does it at once.
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (frames, how) { return animate.call(this, frames, { ...(typeof how === "object" ? how : {}), duration: 0, delay: 0 }); };
  // Only the last frame of a step is looked at. Drawing the others in 3D takes minutes on a machine without a graphics card.
  let unseen = false;
  for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
    const draw = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...a) { if (!unseen) draw.apply(this, a); };
  }
  window.run = (y, frames) => {
    scrollTo({ top: y, behavior: "instant" });
    dispatchEvent(new Event("scroll"));
    for (let i = 0; i < frames; i++) {
      now += 1000 / 60;
      unseen = i < frames - 1;
      // At rest the page draws nothing, and its last picture would be one that was left out.
      if (!unseen) dispatchEvent(new Event("scroll"));
      const list = [...waiting.values()];
      waiting.clear();
      for (const f of list) f(now);
    }
    unseen = false;
  };
};

const look = async (page) => sharp(await page.screenshot({ timeout: 120000 })).resize({ width: 480 }).removeAlpha().raw().toBuffer();
const differ = (a, b) => {
  let n = 0;
  for (let i = 0; i < a.length; i += 3) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 6) n++;
  return (n * 3000) / a.length;
};

async function load(size, flat, init) {
  const { browser, page } = await open({ ...size, init: `(${clock})();${init ? `(${init})();` : ""}` });
  await page.waitForSelector(`.home[data-live]${flat ? "" : ":not([data-flat])"}`, { timeout: 90000 });
  // The snow and what CSS moves go by the real clock.
  await page.addStyleTag({ content: ".snow{display:none!important}*,*::before,*::after{animation:none!important;transition:none!important}" });
  await sleep(1000);
  const long = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  // Every photo is there before the first step.
  await page.evaluate((y) => window.run(y, 60), long);
  await page.waitForFunction(() => [...document.querySelectorAll('[data-el="wall"] a:not([hidden]) img')].every((i) => i.complete && i.naturalWidth), null, { timeout: 60000, polling: 200 });
  return { browser, page, long };
}

async function grade({ size, path, frames, part, control, flat, init }) {
  const pages = await Promise.all([0, 1].map(() => load(size, flat, init)));
  const names = await pages[0].page.evaluate(() => [...document.querySelectorAll("[data-stop]")].map((e) => [e.dataset.stop, e.getBoundingClientRect().top + scrollY]).sort((a, b) => a[1] - b[1]));
  const where = (y) => { const near = names.filter((n) => n[1] <= y + 5).pop() ?? ["top", 0]; return `${near[0]} +${((y - near[1]) / size.height).toFixed(2)}`; };
  const from = part ? names.find((n) => n[0] === "telogify")[1] : 0, [low, high] = part ? part.map((v) => Math.round(from + v * size.height)) : [0, pages[0].long];
  const places = path(Math.floor((high - low) / STEP) + 1).map((i) => low + i * STEP), rows = [];
  await Promise.all(pages.map(({ page }) => page.evaluate((y) => window.run(y, 240), places[0])));
  let before = null;
  for (let i = 0; i < places.length; i++) {
    const [ahead, behind] = await Promise.all(pages.map(async ({ page }, k) => {
      await page.evaluate(([y, n]) => window.run(y, n), [places[Math.max(0, control ? i : i - k)], frames]);
      return look(page);
    }));
    if (before) rows.push({ i, y: places[i], n: control ? differ(ahead, behind) : Math.min(differ(ahead, behind), differ(ahead, before)) });
    before = ahead;
  }
  await Promise.all(pages.map((p) => p.browser.close()));
  const log = rows.map((o) => `${(o.y / size.height).toFixed(2).padStart(6)}  ${where(o.y).padEnd(22)} ${o.n.toFixed(1).padStart(6)}`);
  // A run that looked at nothing must not pass.
  if (!(rows.length > 20)) return { log, bad: [`only ${rows.length} steps were looked at`] };
  if (control) return { log, bad: rows.filter((o) => o.n > LEAST / 3).map((o) => `${o.n.toFixed(1)} at ${where(o.y)}`) };
  const thin = new Set(rows.filter((o, i) => o.n < LEAST || (i > 1 && Math.max(o.n, rows[i - 1].n, rows[i - 2].n) < CLEAR)).map((o) => `${o.n < LEAST ? "nothing" : "hardly anything"} at ${where(o.y)}`));
  return { log, bad: [...thin] };
}

const [only] = process.argv.slice(2);
if (only === "--list") {
  console.log(JSON.stringify(Object.keys(cases)));
  process.exit();
}
const todo = Object.entries(cases).filter(([name]) => !only || name.includes(only));
check("there is something to grade", todo.length > 0, only);
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let next = todo.shift(); next; next = todo.shift()) {
    const [name, how] = next, { log, bad } = await grade(how);
    if (process.env.VERBOSE) console.log(log.map((l) => `${name}  ${l}`).join("\n"));
    check(how.control ? `${name}: two pages in step look the same` : `${name}: every scroll shows something`, !bad.length, bad.length > 12 ? `${bad.slice(0, 12).join("; ")}; and ${bad.length - 12} more` : bad.join("; "));
  }
}));
finish();
