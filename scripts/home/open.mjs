// Shared by the scripts here: opens the page, collects console errors, and keeps every sound off the speakers.
import * as playwright from "playwright";

export const URL_ = process.env.URL ?? "http://localhost:3000/";
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const mute = () => {
  HTMLMediaElement.prototype.play = () => Promise.resolve();
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to !== this.context.destination) return connect.call(this, to, ...rest);
    const gain = this.context.createGain();
    gain.gain.value = 0;
    connect.call(gain, to);
    connect.call(this, gain, ...rest);
    return to;
  };
};

export async function open({ width = 440, height = 840, url = URL_, init, ...context } = {}) {
  const engine = process.env.ENGINE ?? "chromium", browser = await playwright[engine].launch(
    // The real graphics card. Without it Chromium draws in software and warns about that. The machines at GitHub have none.
    engine === "chromium" ? { channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", ...(process.platform === "darwin" ? ["--use-angle=metal"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])] } : {},
  );
  const page = await (await browser.newContext({ viewport: { width, height }, ...context })).newPage();
  await page.addInitScript(mute);
  if (init) await page.addInitScript(init);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    // Vercel's scripts exist only on Vercel. Firefox also reports fonts the shared layout
    // preloads for other pages, and says so when the page gives its WebGL context back on leaving.
    if (["error", "warning"].includes(m.type()) && !/_vercel|404|preload|WebGL context was lost/.test(m.text() + m.location().url)) errors.push(m.text());
  });
  await page.goto(url, { waitUntil: "load" });
  return { browser, page, errors, engine };
}

let failures = 0;
export const check = (label, ok, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "  ok" : "FAIL"}  ${label}${detail === "" ? "" : `  ${detail}`}`);
};
export const finish = () => {
  console.log(failures ? `\n${failures} failed` : "\nAll passed.");
  process.exit(failures ? 1 : 0);
};
