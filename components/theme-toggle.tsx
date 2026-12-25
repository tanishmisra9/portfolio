"use client";

import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { HOVER_FILL_LINK, HoverFill } from "@/components/ui/hover-fill";
import { Tooltip } from "@/components/ui/tooltip";
import { dip } from "@/lib/dip";

/*
 * The switch is a "dip" (lib/dip.ts): a cover in the OLD background colour fades in, the theme swaps underneath it, then
 * the cover fades out to reveal the new theme. Fading every element's colour instead (the old `theme-fade` approach) made
 * text and background cross through the same grey mid-way, and WebKit repainted the huge hero letters ~160ms after
 * everything else, so they vanished and then darkened late.
 */
export function ThemeToggle({ className = "", cover }: { className?: string; /** Colour on screen now, where it isn't the body's. */ cover?: () => string | undefined }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const dippingRef = useRef(false);
  useEffect(() => setMounted(true), []);

  const isDark = mounted ? resolvedTheme === "dark" : true;
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";
  const toggle = () => {
    if (dippingRef.current) return;
    dippingRef.current = true;
    dip(
      cover?.() || getComputedStyle(document.body).backgroundColor,
      () => setTheme(isDark ? "light" : "dark"),
      () => {
        dippingRef.current = false;
      },
    );
  };

  return (
    <Tooltip label={label} align="end" className={className}>
      <button
        type="button"
        className={`${HOVER_FILL_LINK} flex shrink-0 items-center justify-center p-2 text-muted`}
        onMouseDown={(e) => {
          // Keep the Safari focus ring off on click, but blur a focused field first: admin fields commit on blur, and
          // a cancelled mousedown otherwise leaves them focused (same rule as noMouseFocus / IconButton).
          const a = document.activeElement;
          if (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement) a.blur();
          e.preventDefault();
        }}
        aria-label={label}
        onClick={toggle}
      >
        {/* Icon shows the action a click performs, not the current theme: moon (go dark) while light, sun (go light) while dark.
            It swaps instantly: the dip cover hides the change, and animating it only made it visible mid-swap. Rendered
            only after mount so a light-theme visitor never sees a flash of the wrong icon. */}
        <HoverFill>
          <span className="grid h-6 w-6 shrink-0 -translate-y-px place-items-center">
            {mounted ? isDark ? <Sun className="h-5 w-5" aria-hidden /> : <Moon className="h-5 w-5" aria-hidden /> : null}
          </span>
        </HoverFill>
      </button>
    </Tooltip>
  );
}
