const DIP_IN_MS = 120;
const DIP_OUT_MS = 220;

/**
 * A big change made unseen: a full-screen cover fades in, `change` runs underneath it, the cover fades out. Used by the
 * theme switch and by jumps on the home page. With reduced motion the change simply happens. Only opacity animates, on a
 * constant background colour, so no element is ever seen mid-transition.
 */
export function dip(color: string, change: () => void, done: () => void) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    change();
    done();
    return;
  }
  const cover = document.createElement("div");
  cover.setAttribute("aria-hidden", "true");
  cover.style.cssText = `position:fixed;inset:0;z-index:10010;pointer-events:none;opacity:0;background:${color};transition:opacity ${DIP_IN_MS}ms ease-out`;
  document.body.appendChild(cover);
  // Timers only, never requestAnimationFrame: rAF doesn't fire in a hidden tab, which would strand the cover on
  // screen and leave `done()` uncalled (the toggle would ignore every later click).
  cover.getBoundingClientRect(); // commit opacity:0 so the next style change transitions
  cover.style.opacity = "1";
  window.setTimeout(() => {
    try {
      change();
    } catch {
      cover.remove();
      done();
      return;
    }
    // Let the change paint under the cover before it lifts.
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
