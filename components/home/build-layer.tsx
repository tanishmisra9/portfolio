"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { BuildEngine } from "@/components/home/build-engine";
import type { BuildPhase } from "@/lib/state-machines";

/** Once per page load: coming back to the home page doesn't replay it (a reload does). */
let played = false;

/** Runs the build (build-engine.ts). Reduced motion: the CSS never hides anything and this does nothing. */
export function BuildLayer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<BuildPhase>("waiting");

  // Layout effect: on a client-side return the first frame must already be in its final phase.
  useLayoutEffect(() => {
    if (!canvas.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const engine = new BuildEngine(canvas.current, (p) => {
      if (p !== "opening") played = true;
      setPhase(p);
    });
    engine.start(!played);
    return () => engine.destroy();
  }, []);

  return (
    <div className="build-layer" data-phase={phase}>
      <canvas ref={canvas} aria-hidden className="pointer-events-none fixed inset-0 z-[60] h-full w-full" />
    </div>
  );
}
