// The page without JavaScript, without WebGL, and with reduced motion.
import { check, finish, open, sleep } from "./open.mjs";

const frames = (page) => page.evaluate(async () => {
  let n = 0;
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = (f) => (n++, raf(f));
  await new Promise((done) => setTimeout(done, 1200));
  window.requestAnimationFrame = raf;
  return n;
});
const scroll = async (page, screens) => {
  await page.evaluate((r) => scrollTo(0, r * innerHeight), screens);
  await sleep(900);
};

{
  const { browser, page } = await open({ javaScriptEnabled: false });
  await sleep(500);
  const hidden = await page.evaluate(() => {
    const missing = [];
    for (const e of document.querySelectorAll(".home h1, .home h2, .home h3, .home p, .home dt, .home dd, .home li, .home main a")) {
      if (!e.textContent.trim() || e.closest("[hidden]")) continue;
      const b = e.getBoundingClientRect();
      let opacity = 1;
      for (let x = e; x; x = x.parentElement) opacity *= Number(getComputedStyle(x).opacity);
      if (b.width < 2 || b.height < 2 || opacity < 1 || b.right > innerWidth + 1) missing.push(e.textContent.trim().slice(0, 30));
    }
    return missing;
  });
  check("no JavaScript: every line of text shows", !hidden.length, hidden.join(" | "));
  // Two lines in the same place cannot be read.
  const overlap = await page.evaluate(() => {
    const lines = [...document.querySelectorAll(".home main :is(h1, h2, h3, p, dt, dd)")].filter((e) => !e.closest("[hidden]")).map((e) => [e, e.getBoundingClientRect()]).filter(([, b]) => b.height > 2);
    return lines.flatMap(([a, p], i) => lines.slice(i + 1).filter(([b, q]) => !a.contains(b) && !b.contains(a) && Math.min(p.right, q.right) - Math.max(p.left, q.left) > 4 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 6).map(([b]) => `${a.textContent.slice(0, 20)} / ${b.textContent.slice(0, 20)}`));
  });
  check("no JavaScript: no two lines overlap", !overlap.length, overlap.join(" | "));
  await browser.close();
}
{
  const { browser, page, errors } = await open({
    init: () => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        return /webgl/.test(kind) ? null : get.call(this, kind, ...rest);
      };
    },
  });
  await page.waitForSelector(".home[data-live]");
  await page.evaluate(() => document.getElementById("skills").scrollIntoView());
  await sleep(1200);
  const list = await page.locator('[data-el="skill-list"]').boundingBox();
  check("no WebGL: the skills are a list", !!list && list.height > 100);
  check("no WebGL: no console errors", !errors.length, errors.join(" | "));
  await browser.close();
}
{
  const { browser, page, errors } = await open({ reducedMotion: "reduce" });
  await page.waitForSelector(".home[data-live]");
  await sleep(2500);
  for (const r of [0, 5, 10, 14, 24]) {
    await scroll(page, r);
    const n = await frames(page);
    check(`reduced motion: nothing is drawn at rest, ${r} screens down`, n === 0, n);
  }
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await sleep(1500);
  await scroll(page, 0);
  const moving = await frames(page);
  check("turning motion back on is picked up", moving > 20, moving);
  check("reduced motion: no console errors", !errors.length, errors.join(" | "));
  await browser.close();
}
{
  // With motion on, a still part of the page draws nothing either.
  const { browser, page, errors } = await open();
  await page.waitForSelector(".home[data-live]");
  await sleep(3000);
  for (const id of ["experience", "education"]) {
    await page.evaluate((id) => document.getElementById(id).scrollIntoView(), id);
    await sleep(2500);
    const n = await frames(page);
    check(`nothing is drawn while reading ${id}`, n === 0, n);
  }
  check("no sideways scroll", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  check("no console errors", !errors.length, errors.join(" | "));
  await browser.close();
}
finish();
