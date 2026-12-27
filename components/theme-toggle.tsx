"use client";

import { useTheme } from "next-themes";
import { Around } from "@theme-toggles/react";
import "@theme-toggles/react/styles/around.css";
import { useEffect, useRef, useState } from "react";
import { HOVER_FILL_LINK } from "@/components/ui/hover-fill";
import { Tooltip } from "@/components/ui/tooltip";

const DIP_IN_MS = 120;
const DIP_OUT_MS = 220;

/**
 * Theme switch as a "dip": a full-screen cover in the OLD background colour fades in, the theme swaps underneath
 * it, then the cover fades out to reveal the new theme. Fading every element's colour instead (the old
 * `theme-fade` approach) made text and background cross through the same grey mid-way, and WebKit repainted the
 * huge hero letters ~160ms after everything else, so they vanished and then darkened late. Under the cover no
 * element is ever mid-transition. Only opacity animates, on a constant background colour.
 */
function dipTo(next: string, setTheme: (t: string) => void, done: () => void) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    setTheme(next);
    done();
    return;
  }
  const cover = document.createElement("div");
  cover.setAttribute("aria-hidden", "true");
  cover.style.cssText = `position:fixed;inset:0;z-index:10010;pointer-events:none;opacity:0;background:${getComputedStyle(document.body).backgroundColor};transition:opacity ${DIP_IN_MS}ms ease-out`;
  document.body.appendChild(cover);
  // Timers only, never requestAnimationFrame: rAF doesn't fire in a hidden tab, which would strand the cover on
  // screen and leave `done()` uncalled (the toggle would ignore every later click).
  cover.getBoundingClientRect(); // commit opacity:0 so the next style change transitions
  cover.style.opacity = "1";
  window.setTimeout(() => {
    try {
      setTheme(next);
    } catch {
      cover.remove();
      done();
      return;
    }
    // Let the class swap paint under the cover before it lifts.
    window.setTimeout(() => {
      cover.style.transition = `opacity ${DIP_OUT_MS}ms ease-in`;
      cover.style.opacity = "0";
      window.setTimeout(() => {
        cover.remove();
        done();
      }, DIP_OUT_MS + 30);
    }, 50);
  }, DIP_IN_MS + 50);
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const dippingRef = useRef(false);
  useEffect(() => setMounted(true), []);

  const isDark = mounted ? resolvedTheme === "dark" : true;
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";
  const toggle = () => {
    if (dippingRef.current) return;
    dippingRef.current = true;
    dipTo(isDark ? "light" : "dark", setTheme, () => {
      dippingRef.current = false;
    });
  };

  return (
    <Tooltip label={label} align="end" className={className}>
      {/* toggles.dev "Around". It follows the `dark` class on <html>. The hover fill is a ::before, because the component
          takes no children for HoverFill to wrap. An empty title stops its own native tooltip. */}
      <Around
        duration={800}
        title=""
        data-theme-toggle
        data-fill-self
        className={`${HOVER_FILL_LINK} flex shrink-0 p-2.5 text-xl text-muted transition-colors duration-200 before:absolute before:inset-0 before:origin-bottom before:scale-y-0 before:bg-fg before:transition-transform before:duration-200 before:ease-out hover:text-bg hover:before:scale-y-100 focus-visible:text-bg focus-visible:before:scale-y-100 data-[tapped]:text-bg data-[tapped]:before:scale-y-100 motion-reduce:before:transition-none [&>svg]:relative`}
        onMouseDown={(e) => {
          // Keep the Safari focus ring off on click, but blur a focused field first: admin fields commit on blur, and
          // a cancelled mousedown otherwise leaves them focused (same rule as noMouseFocus / IconButton).
          const a = document.activeElement;
          if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) a.blur();
          e.preventDefault();
        }}
        aria-label={label}
        onClick={toggle}
      />
    </Tooltip>
  );
}
