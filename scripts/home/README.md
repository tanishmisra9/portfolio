# Home page browser checks (dev-only)

What `npm run check:home` cannot see. Only the scroll grading runs in CI.

**Setup.** Playwright is not a project dependency: `npm i --no-save playwright && npx playwright install`.

**Always check a production build:** `npm run build && npx next start -p 3000`. `URL` overrides the address, `ENGINE` the browser (`chromium`, `webkit`, `firefox`). Sound is cut off before it reaches the speakers.

| Script | What it fails on |
|---|---|
| `keyboard.mjs` | A Tab stop that is off the screen, covered, see-through or has no focus ring, at three sizes. |
| `fallbacks.mjs` | No JavaScript, no WebGL, reduced motion: missing text, frames drawn at rest, console errors, sideways scroll. |
| `jumps.mjs` | A header that differs from the other pages, focus after arriving at a section, invisible photos taking clicks, scrolling behind the menu, broken hashes, old browsers, an engine that arrives late, leaks, width-only resizes, late fonts, the coffee headline at a normal pace, taps that set off the radio, photos that failed. A word after the name runs only the matching cases. Run it from the repo root. |
| `nav.mjs` (`npm run check:nav`) | A word or icon of the menu that cannot be read against what is behind it, over the whole page and on the others. `BREAK=1` must fail. |
| `effect.mjs` (`npm run check:scroll`) | Any 50 px of scroll that show nothing, or 150 px that show hardly anything. See below. |
| `sound.mjs` | Sound before the first press, or none after it; a silent scene; a sound that lasts at rest (only the candle may, softly); a burst after a jump; a car engine without a car; a stall on the first press. `VERBOSE=1` prints how loud each half screen is. |
| `story.mjs` | "How I got here": a moment that is not square, sharp or whole while it is read; a next one that can be read too early; earlier ones that are gone, or that go on moving about; a stop on the way without a readable headline; a moment that shows before the heading; a camera that stops, rushes, jolts, goes on moving at rest or comes back another way; a LinkedIn link that takes no click; a list that shows before the last moment has had the view to itself, or does not then have it alone; a focus slip on every arrival, on none, the same each pass, or while nothing is scrolled; a rearrangement before the lens; words that can still be read once there is a camera; a list that is not in the middle; a picture that changes when the page hands it to the glass; photos that are not on the camera's screen on the way in, or take a click before the camera is gone; a heading that is not whole afterwards; anything left behind after a jump. A size after the name (`390x760`) runs only that one. `BREAK=1` must fail. |
| `leave.mjs` | Anything still alive after leaving and returning ten times: listeners, frames, timers, observers, WebGL contexts, audio. |

## No scroll without an effect

`effect.mjs` grades that rule. It goes through the page 50 px at a time, down, up, slowly, quickly and turning around, on a desktop and a phone, by day, and without 3D. `VERBOSE=1` prints the score of every step: how much of the page changed, per thousand.

- **What counts.** Two pages run on one made-up clock, one a step behind. Only what differs between them came from the scroll. Comparing a page with itself a moment later does not work: falling ice, smoke and the flame change it anyway.
- **The control cases** keep both pages in step, and they must then look identical. If a control fails, something runs on the real clock (a timer, a CSS animation, a random number) and no other result can be trusted. Fix that first.
- **When it fails**, it says where, in screens from the nearest section. Close the gap: start one move where the last one ends, or let the scene drift. Do not lower `LEAST` or `CLEAR`.
- **A new scene** is graded without doing anything. If it behaves differently after a turn, widen `part` in the `turning` case.
- **In CI** (`.github/workflows/scroll.yml`) every push that can change the page builds it with made-up content (`content-fixture.cjs`: no database, no secrets) and grades each case on its own machine. Here it runs against whatever `URL` serves, so also against the real content. Both matter: a gap can depend on how long the text is.
