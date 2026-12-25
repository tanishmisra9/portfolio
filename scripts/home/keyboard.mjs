// Tabs through the whole page. Every stop has to be on screen, uncovered, solid and ringed once it has focus.
import { check, finish, open, sleep } from "./open.mjs";

for (const [width, height] of [[440, 840], [886, 655], [1440, 860]]) {
  const { browser, page, errors, engine } = await open({ width, height });
  await page.waitForSelector(".home[data-live]");
  await sleep(2500);
  let stops = 0;
  for (; stops < 120; stops++) {
    await page.keyboard.press(engine === "webkit" ? "Alt+Tab" : "Tab");
    await sleep(550);
    const at = await page.evaluate(() => {
      const e = document.activeElement;
      if (!e || e === document.body) return null;
      const b = e.getBoundingClientRect(), css = getComputedStyle(e);
      let opacity = 1;
      for (let x = e; x; x = x.parentElement) opacity *= Number(getComputedStyle(x).opacity);
      const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return {
        name: (e.textContent.trim() || e.ariaLabel || e.querySelector("img")?.alt || e.tagName).slice(0, 30),
        seen: !!top && (e.contains(top) || top.contains(e)), opacity,
        ring: css.outlineStyle !== "none" || css.boxShadow !== "none",
      };
    });
    if (!at) break;
    if (!at.seen || at.opacity < 0.8 || !at.ring) check(`${width}x${height}: "${at.name}"`, false, JSON.stringify(at));
  }
  check(`${width}x${height}: walked every stop to the end`, stops > 25 && stops < 120, stops);
  check(`${width}x${height}: no console errors`, !errors.length, errors.join(" | "));
  await browser.close();
}
finish();
