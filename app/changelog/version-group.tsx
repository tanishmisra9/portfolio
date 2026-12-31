"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ChevronDown } from "lucide-react";
import { SOFT_BRIGHTEN, SOFT_FILL_GROUP, SoftFill } from "@/components/ui/soft-fill";
import { Tooltip } from "@/components/ui/tooltip";

/**
 * All releases of one major version, behind a heading that opens and closes them. The heading sticks below the site
 * header, so a version can be closed from anywhere inside it.
 */
export function VersionGroup({ major, note, startOpen, children }: { major: string; note: string; startOpen: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  const section = useRef<HTMLElement>(null), body = useRef<HTMLDivElement>(null), list = useId();

  // A link to one release (#v2.1.0) opens the version it is in.
  useEffect(() => {
    const reveal = () => {
      const id = location.hash.slice(1), release = id && document.getElementById(id);
      if (!release || !section.current?.contains(release)) return;
      requestAnimationFrame(() => {
        const list = body.current;
        if (!list) return;
        // At once: while it is still growing, the release is not where it will be.
        list.style.transition = "none";
        flushSync(() => setOpen(true));
        release.scrollIntoView({ behavior: "instant" });
        list.style.transition = "";
      });
    };
    reveal();
    addEventListener("hashchange", reveal);
    return () => removeEventListener("hashchange", reveal);
  }, []);

  const toggle = () => {
    // Closed from halfway down: go to its start first, or the page would end up somewhere in the next version.
    const el = section.current;
    if (open && el && el.getBoundingClientRect().top < parseFloat(getComputedStyle(el).scrollMarginTop)) el.scrollIntoView({ behavior: "instant" });
    setOpen(!open);
  };

  return (
    <section ref={section} className="scroll-mt-20 border-b border-border">
      {/* What has scrolled past the heading is gone, and does not come out above it, behind the menu. */}
      {open && (
        <div aria-hidden className="sticky top-0 z-[5] h-0">
          <div className="-mx-6 h-20 bg-bg" />
        </div>
      )}
      <h2 className={`${SOFT_FILL_GROUP} !sticky top-20 z-10 -mx-6 bg-bg`}>
        <SoftFill />
        <Tooltip label={`${open ? "Hide" : "Show"} every release of version ${major}`} align="start" className="w-full">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={list}
            onMouseDown={(e) => e.preventDefault()}
            onClick={toggle}
            className="flex w-full items-center gap-4 px-6 py-5 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-fg/70"
          >
            <span className="flex grow flex-col sm:flex-row sm:items-center sm:justify-between">
              <span className="font-display text-2xl/[1.4] font-extrabold tracking-tight text-fg">Version {major}</span>
              <span className={`text-sm font-[300] tabular-nums text-muted ${SOFT_BRIGHTEN}`}>{note}</span>
            </span>
            <ChevronDown aria-hidden className={`size-5 shrink-0 text-fg transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
          </button>
        </Tooltip>
      </h2>
      <div
        ref={body}
        id={list}
        inert={!open}
        className={`-mx-6 grid transition-[grid-template-rows,visibility] duration-300 ease-out motion-reduce:transition-none ${open ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]"}`}
      >
        <div className="min-h-0 overflow-hidden px-6">{children}</div>
      </div>
    </section>
  );
}
