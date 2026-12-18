"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { BuildEngine } from "@/components/home/build-engine";
import { Tooltip } from "@/components/ui/tooltip";
import type { BuildPhase } from "@/lib/state-machines";

/** Once per page load: coming back to the home page doesn't replay it (a reload does). */
let played = false;

const DONE_MS = 6000;
const DOTS = ["#f58be0", "#45d6a4", "#ffc24d", "#58c4f6", "#ff5a5a"];
const BUTTON =
  "flex h-10 min-w-10 items-center justify-center bg-fg/10 px-2.5 text-xs font-medium sm:h-8 sm:min-w-8 text-fg transition-colors hover:bg-fg/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/70";

/** Runs the build (build-engine.ts) and shows its status bar. Reduced motion: the CSS never hides anything and this does nothing. */
export function BuildLayer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<BuildEngine | null>(null);
  const [phase, setPhase] = useState<BuildPhase>("waiting");
  const [working, setWorking] = useState(false);
  const [lingering, setLingering] = useState(false);
  const [count, setCount] = useState({ built: 0, total: 0 });
  const [agents, setAgents] = useState(0);
  const [fast, setFast] = useState(false);
  const [closed, setClosed] = useState(false);

  // Layout effect: on a client-side return the first frame must already be in its final phase.
  useLayoutEffect(() => {
    if (!canvas.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const e = new BuildEngine(canvas.current, {
      phase: (p) => {
        if (p !== "opening") played = true;
        setPhase(p);
      },
      progress: (built, total) => setCount({ built, total }),
      working: setWorking,
    });
    engine.current = e;
    e.start(!played);
    setAgents(e.agentCount);
    return () => e.destroy();
  }, []);

  useEffect(() => {
    if (phase !== "done") return;
    setLingering(true);
    const t = setTimeout(() => setLingering(false), DONE_MS);
    return () => clearTimeout(t);
  }, [phase]);

  const done = phase === "done";
  const open = !closed && phase !== "quiet" && (done ? lingering : working);
  const scanning = phase === "opening" && count.built === 0;

  return (
    <div className="build-layer" data-phase={phase}>
      <canvas ref={canvas} aria-hidden className="pointer-events-none fixed inset-0 z-[60] h-full w-full" />
      <div
        data-build-bar
        role="group"
        aria-label="Page build"
        className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-[61] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap border border-border-strong bg-bg p-1.5 pl-3 font-sans text-xs text-muted transition-[opacity,visibility] duration-300 ${
          // Stays while it's being used; once closed, the pointer still resting on it must not keep it up.
          closed ? "" : "focus-within:visible focus-within:opacity-100 hover:visible hover:opacity-100"
        } ${open ? "visible opacity-100" : "invisible opacity-0"}`}
      >
        {scanning ? (
          <span className="pr-2">Scanning page…</span>
        ) : (
          <>
            <span aria-hidden className="hidden -space-x-1 sm:flex">
              {DOTS.map((c) => (
                <span key={c} className="size-3 rounded-full" style={{ background: c }} />
              ))}
            </span>
            <span className="tabular-nums">
              <b className="font-semibold text-fg">{agents}</b> agents
            </span>
            <span className="tabular-nums">
              <b className="font-semibold text-fg">{count.built}</b> / {count.total} layers
            </span>
            <span aria-hidden className="hidden h-0.5 w-14 overflow-hidden bg-fg/15 sm:block">
              <span
                className="block h-full origin-left bg-[#3a9bea] transition-transform duration-200"
                style={{ transform: `scaleX(${count.total ? count.built / count.total : 0})` }}
              />
            </span>
          </>
        )}
        {done ? (
          <Tooltip label="Clear the page and watch it being built again">
            <button type="button" onClick={() => engine.current?.replay()} className={`${BUTTON} !bg-[#0b6bcb] !text-white hover:!bg-[#095aab]`}>
              Replay
            </button>
          </Tooltip>
        ) : (
          <Tooltip label={fast ? "Slow the cursors back to normal" : "Make the cursors work twice as fast"}>
            <button
              type="button"
              aria-label={fast ? "Speed 2×, switch to 1×" : "Speed 1×, switch to 2×"}
              onClick={() => {
                if (engine.current) engine.current.speed = fast ? 1 : 2;
                setFast(!fast);
              }}
              className={BUTTON}
            >
              {fast ? "2×" : "1×"}
            </button>
          </Tooltip>
        )}
        <Tooltip label={done ? "Hide this bar" : "Skip the build and show the page"}>
          <button
            type="button"
            aria-label={done ? "Hide this bar" : "Skip the build"}
            onClick={() => {
              setClosed(true);
              if (!done) engine.current?.quit();
            }}
            className={BUTTON}
          >
            <X aria-hidden className="size-3.5" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
