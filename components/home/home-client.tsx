"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import type { SkillGroup } from "./content";
import type { Engine } from "./engine";

/**
 * Without scripts the page is an ordinary one: `data-plain` (see home.css) lays everything out as text. This runs before
 * the first paint and takes it off. If the engine has not started eight seconds later, it goes back on, marked
 * `late`: by now somebody may be reading it.
 */
const UNPLAIN = `(function(e){e.removeAttribute("data-plain");setTimeout(function(){e.isConnected&&!e.hasAttribute("data-live")&&e.setAttribute("data-plain","late")},8000)})(document.currentScript.parentElement)`;

export function HomeClient({ className, skills, steps, children }: { className: string; skills: SkillGroup[]; steps: readonly string[]; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null), engine = useRef<Engine | null>(null);

  // The script above does not run when this page is reached from another one.
  useLayoutEffect(() => {
    if (root.current?.dataset.plain !== "late") root.current?.removeAttribute("data-plain");
  }, []);

  // The page never changes these while it is open, so they do not restart the engine.
  const given = useRef({ skills, steps });
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let gone = false, turn = 0;
    const run = async () => {
      const mine = ++turn, fonts = loadFonts(el);
      let late = true;
      void fonts.then(() => (late = false));
      try {
        const [{ createEngine }] = await Promise.all([import("./engine"), Promise.race([fonts, new Promise((done) => setTimeout(done, 3000))])]);
        if (gone || mine !== turn) return;
        // Too late: they are reading the plain page, and the other one has everything somewhere else.
        if (el.dataset.plain === "late" && scrollY > 0) return;
        engine.current?.destroy();
        engine.current = createEngine(el, { ...given.current, still: calm.matches });
        el.setAttribute("data-live", "");
        el.removeAttribute("data-plain");
        // Building it and laying the page out are two jobs. In between the browser can answer a tap.
        await new Promise((done) => setTimeout(done));
        if (gone || mine !== turn) return;
        engine.current.start();
        // On a slow connection the page starts in the fallback font, and is measured again once the real one is here.
        // Not with the `loadingdone` event: Safari does not send it.
        if (late) void fonts.then(() => !gone && mine === turn && engine.current?.refit());
      } catch (e) {
        if (gone) return;
        console.error("home: showing the plain page", e);
        engine.current?.destroy();
        engine.current = null;
        el.setAttribute("data-plain", "");
      }
    };
    void run();
    calm.addEventListener("change", run);
    return () => {
      gone = true;
      calm.removeEventListener("change", run);
      engine.current?.destroy();
      engine.current = null;
    };
  }, []);

  return (
    <div ref={root} className={className} data-plain="" data-flat="" suppressHydrationWarning>
      {/* As plain text on the client: React warns about scripts it renders there, and this one is only for the first load. */}
      <script type={typeof window === "undefined" ? "text/javascript" : "text/plain"} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: UNPLAIN }} />
      {children}
    </div>
  );
}

/** What is measured and drawn on canvas needs the real letters. A font that will not load must not hold the page up. */
function loadFonts(el: HTMLElement) {
  // Only the first family: asking for the whole list also downloads every fallback in it, 989 kB for one of them.
  const [font] = getComputedStyle(el).fontFamily.split(",");
  return Promise.allSettled([300, 400, 500, 600, 700, 800].map((weight) => document.fonts.load(`${weight} 40px ${font}`)));
}
