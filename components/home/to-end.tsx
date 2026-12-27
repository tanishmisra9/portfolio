"use client";

import { ChevronDown } from "lucide-react";
import { HOVER_FILL_LINK, HoverFill } from "@/components/ui/hover-fill";
import { Tooltip } from "@/components/ui/tooltip";
import { glideTo } from "@/lib/glide";

/** From the very top to the contact lines at the very end: the other half of the footer's back-to-top arrow. */
export function ToEnd() {
  return (
    <Tooltip label="Skip to the end" className="!absolute bottom-0 right-0">
      <button
        type="button"
        aria-label="Skip to the end"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() =>
          glideTo(document.documentElement.scrollHeight - window.innerHeight, () => {
            // Tab and screen readers go on from there.
            const end = document.querySelector<HTMLElement>('[data-el="contact"]');
            if (!end) return;
            end.tabIndex = -1;
            end.focus({ preventScroll: true });
          })
        }
        className={`${HOVER_FILL_LINK} -mr-2 flex items-center justify-center p-2 text-muted transition-colors`}
      >
        <HoverFill>
          <ChevronDown className="size-7" strokeWidth={1.25} aria-hidden />
        </HoverFill>
      </button>
    </Tooltip>
  );
}
