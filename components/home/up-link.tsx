"use client";

import { ChevronUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { HOVER_FILL_LINK, HoverFill } from "@/components/ui/hover-fill";
import { Tooltip } from "@/components/ui/tooltip";
import { glideTo } from "@/lib/glide";

/**
 * On the way back up, the section above, in the middle of the menu bar: press it to glide there. The engine writes where the
 * sections begin on `.home` (`data-stops`). Where it would run into the links, only the chevron shows, beside "TM".
 */
export function UpLink() {
  const box = useRef<HTMLDivElement>(null);
  const [to, setTo] = useState<{ name: string; y: number; id: string } | null>(null);
  const [on, setOn] = useState(false);
  const riding = useRef(false);

  useEffect(() => {
    let seen = scrollY, climb = 0;
    const offer = () => {
      const y = scrollY, d = y - seen;
      seen = y;
      if (riding.current) return;
      climb = d < 0 ? climb - d : d > 2 ? 0 : climb;
      const stops: [string, number, string][] = JSON.parse(box.current?.closest<HTMLElement>(".home")?.dataset.stops ?? "[]");
      const above = stops.filter(([, at]) => at < y - innerHeight * 0.6).pop();
      const show = !!above && climb > innerHeight * 0.3 && y > innerHeight * 1.2;
      if (show) setTo({ name: above[0], y: above[1], id: above[2] });
      setOn(show);
    };
    // The reader takes over from a glide (lib/glide.ts), and the link may show again.
    const stop = () => (riding.current = false);
    const takes = ["wheel", "touchstart", "keydown", "mousedown"];
    addEventListener("scroll", offer, { passive: true });
    for (const n of takes) addEventListener(n, stop, { passive: true });
    return () => {
      removeEventListener("scroll", offer);
      for (const n of takes) removeEventListener(n, stop);
    };
  }, []);

  // In the middle only where the whole name is clear of the menu.
  useEffect(() => {
    const el = box.current;
    if (!el || !on) return;
    el.removeAttribute("data-compact");
    const lefts = [...document.querySelectorAll("[data-site-header] :is(a, button)")].map((n) => n.getBoundingClientRect()).filter((r) => r.width);
    const mark = lefts.shift();
    const half = el.offsetWidth / 2, right = Math.min(...lefts.map((r) => r.left));
    const tight = !!mark && (innerWidth / 2 + half + 8 > right || innerWidth / 2 - half - 8 < mark.right);
    el.toggleAttribute("data-compact", tight);
    el.style.left = tight ? `${mark.right + 4}px` : "";
  }, [on, to]);

  const glide = () => {
    if (!to) return;
    const home = box.current?.closest(".home");
    riding.current = true;
    setOn(false);
    glideTo(to.y, () => {
      riding.current = false;
      // Tab goes on from where we arrived, not from the top of the page (as the engine's own jumps do).
      const el = home?.querySelector<HTMLElement>(`[data-sheet="${to.id}"]`) ?? home?.querySelector<HTMLElement>(`[data-el="${to.id === "top" ? "hero" : to.id === "coffee" ? "coffee-line" : to.id}"]`);
      if (!el) return;
      el.tabIndex = -1;
      el.focus({ preventScroll: true });
    });
  };

  return (
    <div ref={box} data-el="up" data-on={on || undefined}>
      <Tooltip label={to ? `Glide back up to ${to.name}` : "Glide back up"}>
        <button type="button" className={`${HOVER_FILL_LINK} flex items-center gap-1.5 px-3 py-1.5`} onClick={glide} tabIndex={on ? 0 : -1} aria-hidden={!on} aria-label={to ? `Back up to ${to.name}` : "Back up"}>
          <HoverFill>
            <span className="flex items-center gap-1.5">
              <ChevronUp size={14} aria-hidden />
              <span>{to?.name}</span>
            </span>
          </HoverFill>
        </button>
      </Tooltip>
    </div>
  );
}
