/** The longest glide, in seconds. */
export const GLIDE = 1.3;
/** How long the glide under way takes, in seconds, or 0. The home page plays one sound for it (engine/hear.ts). */
export let gliding = 0;

/** Eases the page to a height, longer the further it is. Any touch of the page takes over; with reduced motion it jumps. */
export function glideTo(top: number, arrived?: () => void) {
  const from = window.scrollY;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.scrollTo({ top, behavior: "instant" });
    arrived?.();
    return;
  }
  const long = Math.min(GLIDE * 1000, 500 + Math.abs(top - from) / 12), stop = new AbortController();
  let start = 0;
  gliding = long / 1000;
  stop.signal.addEventListener("abort", () => (gliding = 0));
  for (const n of ["wheel", "touchstart", "keydown", "mousedown"]) window.addEventListener(n, () => stop.abort(), { passive: true, signal: stop.signal });
  const step = (now: number) => {
    if (stop.signal.aborted) return;
    start ||= now;
    const t = Math.min(1, (now - start) / long), eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    window.scrollTo({ top: from + (top - from) * eased, behavior: "instant" });
    if (t < 1) requestAnimationFrame(step);
    else {
      stop.abort();
      arrived?.();
    }
  };
  requestAnimationFrame(step);
}
