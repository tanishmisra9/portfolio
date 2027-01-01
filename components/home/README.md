# The home page

One long scroll, drawn as you go: the name melts into a ball, then a wall of "really", F1, Telogify, ice, coffee, Candle, Toyota, a keyboard, two colored sheets (projects, then "How I got here": jobs, schools and certificates, written in content.ts), photos, footer.

| Part | What it does |
|---|---|
| `home-page.tsx` | All the markup, rendered on the server from the published content. `data-el` names what the engine looks up. |
| `content.ts` | What the page says. Lists come from the published snapshot; the story's own lines (F1, Telogify, coffee, Candle, Toyota) are in `STORY`. Telogify's season figures and what people said are typed in by hand there. |
| `engine/lap.ts` | The speeds of Ferrari and Mercedes over one lap of the 2026 British Grand Prix, read off the official timing data with FastF1. `engine/scenes/lap.ts` draws them: one lap that explains how Telogify works. `engine/scenes/floor.ts` paints the red it lies on. |
| `home.css` | Layout and type, all under `.home`. Portrait first; `min-aspect-ratio: 105/100` is "wide". |
| `home-client.tsx` | Starts and stops the engine, and falls back to the plain page. |
| `engine/timeline.ts` | Where everything happens. **Pacing is changed here, and only here.** |
| `engine/index.ts` | The loop: measures, listens, draws a frame while something moves, stops when nothing does. |
| `engine/synth.ts`, `sound.ts`, `hear.ts` | The sounds, made in code in a worker; playing them; and when each one plays. No button: they start with the first click, tap or key press. |
| `engine/scenes/`, `engine/gl/` | One file per scene. `gl/` is the five that need three.js, loaded after the first view. |

## Rules it depends on

- **Links carry no decoration** (no arrows, icons, web addresses or boxes: all were tried and rejected). In a scene they are `Go`, with the fill hover of the menu; in the lists the whole row fills softly.
- **Every row in the lists has the same shape:** name and a note on the left, what it was and its stack or skills on the right (`Row`). The stacks and skills come from `/admin`.
- **A key gets its logo by the word on it** (`engine/gl/icons.ts`). C, spaCy and pgvector have none on purpose.
- **Posts are linked by slug** (`post` in `STORY`) and only while they are published.
- **The line between the two names stays still** (the owner, 2026-12-26). Don't animate its words or letters again.
- **The name melts into a blob that rises away, and the owner likes that** (2026-12-27). At rest the letters are solid: they hold, step to new lengths and settle without swinging. "Goopy" was about the constant swaying and the moving subtitle, not the melt.
- **The menu** belongs to the site and has no background. `engine/nav.ts` gives it colors that suit the scene behind it, and takes them back on leaving.
- **No scroll without an effect.** Every step of the scroll moves something you can see, at any pace. A pause for reading slows down or keeps drifting, it never stops, and one move starts where the last one ends. `scripts/home/effect.mjs` fails on any 50 px that show nothing.
- **The coffee hardly slows for its facts** (`pace` in `timeline.ts`): the words move at about 0.9 of the speed of the scroll. At 0.16 it felt sticky, and at 0.55 to 0.65 still "super stubborn".
- **Several paragraphs arrive as one**, top to bottom (`createLines` in `reveal.ts`).
- **Two clocks.** `r` is scroll in screens; `u` is scene time. Scenes are written in `u`; `buildTimeline` decides how much scroll each stretch takes, from measured content. Never compare a scroll position with a `u` number.
- **Two heights.** Things are laid out in `H` (100svh) and painted down to `V` (100lvh), so a phone's address bar can come and go without a jump or a gap. CSS offsets from the bottom need `--under`.
- **Hidden parts are transparent, not `display: none`** (`show()` sets `data-off`), so screen readers and Tab reach them. Tab scrolls to where a link lives (`stopOf` in `engine/index.ts`): a new link in a scene needs a line there.
- **One WebGL context, four scenes taking turns.** It is handed back on teardown (`forceContextLoss`); browsers allow only a few. If it is lost or missing, `data-flat` shows the F1 heading and the skills as text.
- **A phase of an ice cube** is written only through `move()` (`ICE_PHASE` in `lib/state-machines.ts`).
- **Every listener takes the engine's `signal`** and everything else ends in `destroy()`.
- **The size observer fires once with a size of nothing** while the page is being left. `resized()` ignores it; without that, `buildTimeline` throws.
- **The header is the site's own (`site-header.tsx`), unchanged.** The page starts behind it (`margin-top: calc(-1 * var(--nav))`) and keeps text clear of it. Nothing here may change the root font size or anything else outside `.home`: that changes the header too.
- **`--rem`, not `rem`, for body text.** The site sets the root to 17px on wide windows, which made everything here 6% too large; `--rem` takes that back out.
- **`--paper` and `--ink` are the site's `--bg` and `--fg`**, so the page does not change color on the way to the others. `check:home` fails if they drift apart.
- **Reduced motion** shows only the places in `rests`, with no frames drawn between scrolls. It is picked up while the page is open.
- **Without scripts** the page is plain text (`data-plain`). An inline script takes that off before the first paint and puts it back if the engine has not started after 8 seconds. From then on a reader who has scrolled keeps the plain page, even if the engine still arrives.
- **Arriving at a section (`/#projects`) moves focus too** (`goTo`), to the section and not to its anchor: the anchors all sit at the top of the page, so Tab would start over from there.

## Checking it

`npm run check:home` covers content of every length, the order of the scenes, colors and contrast. What needs a browser is in [`scripts/home/`](../../scripts/home/README.md). Always measure a production build.
