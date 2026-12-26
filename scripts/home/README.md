# Home page browser checks (dev-only)

What `npm run check:home` cannot see. Not run in CI.

**Setup.** Playwright is not a project dependency: `npm i --no-save playwright && npx playwright install`.

**Always check a production build:** `npm run build && npx next start -p 3000`. `URL` overrides the address, `ENGINE` the browser (`chromium`, `webkit`, `firefox`). Sound is cut off before it reaches the speakers.

| Script | What it fails on |
|---|---|
| `keyboard.mjs` | A Tab stop that is off the screen, covered, see-through or has no focus ring, at three sizes. |
| `fallbacks.mjs` | No JavaScript, no WebGL, reduced motion: missing text, frames drawn at rest, console errors, sideways scroll. |
| `jumps.mjs` | A header that differs from the other pages, focus after arriving at a section, invisible photos taking clicks, scrolling behind the menu, broken hashes, old browsers, an engine that arrives late, leaks, width-only resizes, late fonts, the coffee headline at a normal pace, taps that set off the radio, photos that failed. A word after the name runs only the matching cases. Run it from the repo root. |
| `effect.mjs` | Any 50 px of scroll that show nothing: down, up, and slowly over the ice, on a desktop and a phone. A word after the name runs only the matching cases, `VERBOSE=1` prints every step. Chromium. All six at once open twelve browsers, about a minute. |
| `leave.mjs` | Anything still alive after leaving and returning ten times: listeners, frames, timers, observers, WebGL contexts, audio. |
