"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { SkillGroup } from "./content";
import type { Engine } from "./engine";
import { HomeHeader, type Section } from "./home-header";

/**
 * Without scripts the page is an ordinary one: `data-plain` (see home.css) lays everything out as text. This runs before
 * the first paint and takes it off. If the engine has not started eight seconds later, it goes back on, marked
 * `late`: by now somebody may be reading it.
 */
const UNPLAIN = `(function(e){e.removeAttribute("data-plain");setTimeout(function(){e.isConnected&&!e.hasAttribute("data-live")&&e.setAttribute("data-plain","late")},8000)})(document.currentScript.parentElement)`;

export function HomeClient({ className, sections, resume, skills, steps, children }: { className: string; sections: Section[]; resume?: string; skills: SkillGroup[]; steps: readonly string[]; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null), engine = useRef<Engine | null>(null);
  const [above, setAbove] = useState<string | null>(null);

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
      const mine = ++turn;
      try {
        const [{ createEngine }] = await Promise.all([import("./engine"), fontsReady(el)]);
        if (gone || mine !== turn) return;
        // Too late: they are reading the plain page, and the other one has everything somewhere else.
        if (el.dataset.plain === "late" && scrollY > 0) return;
        engine.current?.destroy();
        engine.current = createEngine(el, { ...given.current, still: calm.matches, offer: setAbove });
        el.setAttribute("data-live", "");
        el.removeAttribute("data-plain");
        // Building it and laying the page out are two jobs. In between the browser can answer a tap.
        await new Promise((done) => setTimeout(done));
        if (gone || mine !== turn) return;
        engine.current.start();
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
      <HomeHeader sections={sections} resume={resume} above={above} engine={engine} />
      {children}
    </div>
  );
}

/** What is measured and drawn on canvas needs the real letters. A font that will not load must not hold the page up. */
async function fontsReady(el: HTMLElement) {
  const { fontFamily } = getComputedStyle(el), serif = getComputedStyle(el).getPropertyValue("--home-serif");
  await Promise.race([
    Promise.allSettled([`400 20px ${fontFamily}`, `600 40px ${fontFamily}`, `600 40px ${serif}`].map((f) => document.fonts.load(f))),
    new Promise((done) => setTimeout(done, 3000)),
  ]);
}
