# The home page build

A crew of cursors builds the home page: the opening draws the name and types the tagline; everything below is built as it's scrolled to. Modelled on a screen recording of a browser extension that rebuilds Instagram with agent cursors.

This is the middle of three versions. The owner found the first (blank screen, swarm round a TM mark, rulers, page wash; `feat/agent-build`) too out-there for main, and the second (outlines and fades only; `feat/agent-build-subtle`) too subtle to read as the effect. Typing, solid blocks, size labels and duplicated cards are what make it recognisable: keep them.

- **Files:** `build-engine.ts` (everything that moves), `build-layer.tsx` (the canvas), the `.build-layer` rules in `app/globals.css`, `BUILD_PHASE` / `BUILD_GROUP` in `lib/state-machines.ts`.
- **One fixed canvas draws the cursors, boxes, labels, guides and rulers.** The page stays ordinary HTML, uncovered with inline `opacity` / `clip-path` that is removed afterwards. Rects are read live every frame, so scroll and resize need no code.
- **Mark a piece with `data-build`:** `""` (contents found automatically: headings are typed; paragraphs, links, buttons and tags get a box and then come in with the site's blur), `"card"` (first child is the card; later cards are duplicated from a finished one beside or above), `"hero"` / `"hero-text"` (opening only). CSS hides it until the engine sets `data-built`. The footer is matched by `data-site-footer`. The header isn't part of it.
- **Don't wrap a `data-build` piece in `ScrollReveal`:** two things would own its opacity.

- **The blur is the site's load-in** (`comeIn`, same values as `ScrollReveal`), blended in at the owner's request because the page had lost it. It starts once the box is drawn, and runs as its own animation, so finishing a piece early lets it play out.

## What must stay true

- **The load-in keeps main's order** (owner's request): empty page, the header's own fade, the name part by part with letters sliding in from the left, then the tagline. A version with the name faintly there from the first paint loaded faster on paper but "looks odd", because nothing arrived. Don't bring it back.
- **Nothing may stay hidden.** Every way out goes through `finishGroup()`: scrolling past, keyboard focus, unmount, and the real-time limits (`PIECE_LIMIT` 3s, `OPENING_LIMIT` 6s). If the script never starts, `build-failsafe` in the CSS shows everything after 6s.
- **The limits use real time, the show uses its own clock.** That clock adds at most 50ms a frame, so a slow device slows the show down; without the limits it also kept the content hidden.
- **Opening pieces aren't observed.** `start(false)` (coming back to the page) has to reveal them itself. Missing that left the name invisible after Back.
- **Plays once per page load** (`played`, a module variable). Nothing is stored, so `/privacy` needs no mention.
- **No status bar.** An agent count, speed, skip and replay bar was built and removed at the owner's request (2026-12-18); don't re-add it. Scroll, click or any key fast-forwards the opening.
- Reduced motion: the CSS never hides anything and the engine never starts (phase stays `waiting`).

- **A cursor that's busy without a job** (the one sliding the guide) must be let go in `endOpening()`. Missing that left it on screen, with the loop running, for the whole visit.
- **The failsafe is final.** If it has already shown the page when the script arrives, `start()` marks everything built instead of playing.
- **The first play starts a frame after mount.** Next resets the scroll after child layout effects, so starting at once read the previous page's offset and skipped the opening.
- **Past its limit, a half-built piece only fades in what's missing** (`fadeIn`). Fading the whole piece blinked text that was being read.

- **The clock barely changes speed** (`SPEED`, plus at most `BOOST` while scrolling, eased over `EASE`). Keeping up comes from the fade line instead: whatever is unfinished within `LINE` of the top (the bottom, going up) just fades in. Tried and removed (2.2.1): a per-piece deadline that drove the clock to 7-14x and drew whole sections as one block. It passed a "nothing is late" test and looked glitchy at ordinary scrolling. Don't chase lateness with speed.
- **Direction needs `TURN` px the other way.** A trackpad swipe ends in a few px of rebound; read as "going up", it moves the fade line to the bottom and fades whatever just appeared. Most pieces faded instead of being built until this was guarded (`check:build`, the rebound case).
- **Measure the speed per frame, not when something starts.** Sampling `playbackRate` at animation start reported 1.2x while the clock was spiking to 14x.
- **Interrupting the opening fast-forwards it** (`hurry`); it no longer snaps the name in.
- **Known limit:** in a sustained fast scroll (about 2000 px/s) much of the screen is still unbuilt until you slow down.

## Cost and checks

- `npm run check:build` covers most of those, and scrolling at speed, in a real browser, against a running site (`BASE`, `ENGINE=webkit`; Playwright as in `scripts/perf/README.md`, or point `PLAYWRIGHT_FROM` at a `package.json` that has it). Each was seen to fail on the code before its fix.

- Measured on production builds, median of 3, against 2.1.2: largest paint 0.38s → 0.93s on desktop and 1.05s → 1.56s on a phone profile (4× CPU), because the name is drawn rather than just faded in. Layout shift 0, longest task unchanged, 60fps.
- To check a change, use a production build in Playwright, Chromium and WebKit, muted. Interrupt at random moments, jump to the footer mid-opening, go to another page and come back, load `/#projects`, turn on reduced motion, turn off JavaScript (wait 7s). Each time, no on-screen text may have a combined ancestor opacity under 0.9 or a leftover `clip-path`.
- Knobs: the constants at the top of `build-engine.ts` (opening beats, `HOLD`, `COPY_MS`, cursor colours), `SPEED` (2: every duration is written at 1x), and the cursor count in `start()` (6, or 4 under 768px).
- **Cursors must look busy.** The owner disliked 15 cursors drifting about. Each piece goes to a nearby cursor that has done the least (`freeAgent`), and one with nothing to do leaves at once (`sendHome`). Don't re-add idle wandering.
- **Colour:** whatever a cursor draws is in its own colour (`COLORS` in dark, the deeper `INKS` in light, where label text is white and needs 4.5:1). Red is only for the guide and distances.
