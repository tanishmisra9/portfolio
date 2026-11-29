"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { HOVER_FILL_LINK, HoverFill } from "@/components/ui/hover-fill";
import { IconButton } from "@/components/ui/icon-button";
import { Tooltip } from "@/components/ui/tooltip";

// LQIP placeholder for post and album images.
const BLUR_DATA_URL =
  "data:image/jpeg;base64,/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AJQAB/9k=";

const MAX_ZOOM = 4;
const TAP_ZOOM = 2.5;
const DOUBLE_TAP_MS = 300; // a second tap this soon is ignored, so an iOS double-tap zooms in rather than in-and-out
const DRAG_PX = 6; // a press that moved further is a drag, not a tap
const FILL_MS = 220; // HoverFill's 200ms rise: a touch on the X closes once the fill is up
const SWIPE_PX = 50; // a one-finger, mostly horizontal drag this long at 1x changes picture

type Item = { src: string; alt: string; width: number; height: number; caption?: string };
type Props = Item & {
  linked?: boolean;
  sizes?: string; // the thumbnail's measured rendered width
  priority?: boolean;
  rounded?: string;
};

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A post or album image that opens on its own, with its caption, in a native modal <dialog> (Esc, focus trap and focus return
 *  come with showModal). A linked image keeps its link and gets no preview: a button can't sit inside an <a>. */
export function PostImage({
  src,
  alt,
  width,
  height,
  caption,
  linked,
  sizes = "(max-width: 768px) 100vw, 768px",
  priority,
  rounded = "rounded-lg",
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  // What the preview is showing, or null when closed. The pictures are read from the page on open, so one dialog can
  // step through every previewable image in the post or album without a shared provider.
  const [view, setView] = useState<{ items: Item[]; index: number } | null>(null);
  const shown = view?.items[view.index];
  const many = (view?.items.length ?? 0) > 1;
  const step = useCallback(
    (by: 1 | -1) => setView((v) => v && { ...v, index: (v.index + by + v.items.length) % v.items.length }), // loops
    [],
  );
  const pointerType = useRef("mouse");
  const resetZoom = useRef<() => void>(undefined); // set by Zoomable
  const [resetKey, setResetKey] = useState(0);
  const close = () => dialog.current?.close();
  // Stepping replaces the caption and Reset remounts itself. If that removed the focused node, focus fell to <body>,
  // outside the dialog's key handler, and the arrow keys stopped working.
  useEffect(() => {
    const d = dialog.current;
    if (d?.open && !d.contains(document.activeElement)) d.focus();
  }, [view?.index, resetKey]);

  const image = (
    <Image
      src={src}
      alt={alt}
      width={width}
      height={height}
      style={{ width: "100%", height: "auto" }}
      sizes={sizes}
      priority={priority}
      fetchPriority={priority ? "high" : undefined}
      placeholder="blur"
      blurDataURL={BLUR_DATA_URL}
      quality={72}
      className={`${rounded} border border-border`}
    />
  );
  if (linked) return image;

  return (
    <>
      <button
        type="button"
        // The label replaces the img's own name, so it must carry the alt (what the image shows) or screen readers lose it.
        aria-label={alt || caption ? `Enlarge image: ${alt || caption}` : "Enlarge image"}
        onMouseDown={(e) => e.preventDefault()}
        // Linked images render no button, so they're never part of the set.
        data-post-image={JSON.stringify({ src, alt, width, height, caption } satisfies Item)}
        onClick={(e) => {
          const all = [...(e.currentTarget.closest("article") ?? document).querySelectorAll<HTMLElement>("[data-post-image]")];
          setView({ items: all.map((el) => JSON.parse(el.dataset.postImage!) as Item), index: all.indexOf(e.currentTarget) });
          dialog.current?.showModal();
        }}
        className={`block w-full cursor-zoom-in ${rounded} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/70`}
      >
        {image}
      </button>
      <dialog
        ref={dialog}
        tabIndex={-1} // so it can take focus back
        aria-label={shown?.caption || shown?.alt || "Image"}
        onClose={() => setView(null)}
        onKeyDown={(e) => {
          if (!many || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return; // leave browser shortcuts alone
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          step(e.key === "ArrowRight" ? 1 : -1);
        }}
        // Taps are classified on pointerup by Zoomable (image → zoom, elsewhere → close on the following click), not by
        // the click alone: a click after a drag lands on whatever is under the release point and closed mid-pan.
        // group/preview: Zoomable sets data-zoomed on the dialog past 1x (named, so HoverFill's own `group` is unaffected).
        className="post-image-dialog group/preview m-0 h-dvh max-h-none w-screen max-w-none touch-none bg-bg p-0 text-fg outline-none backdrop:bg-transparent"
      >
        {view && shown && (
          // With arrows: phones keep a bottom strip for them, md+ side gutters, so they never cover the picture.
          <div
            className={`flex h-full flex-col items-center justify-center overflow-hidden p-4 ${many ? "pb-24 md:px-[5.5rem] md:py-10" : "md:p-10"}`}
          >
            <figure className="flex min-h-0 max-w-full flex-col items-center">
              {/* Keyed so each picture is a fresh mount: it starts at 1x and the previous one never lingers. */}
              <Zoomable key={`image-${view.index}`} resetRef={resetZoom} onSwipe={many ? step : undefined}>
                <Image
                  src={shown.src}
                  alt={shown.alt}
                  width={shown.width}
                  height={shown.height}
                  sizes="200vw"
                  quality={75}
                  loading="eager"
                  draggable={false}
                  // Gone once loaded: on very short screens flex squeezes the box, and the fill would show beside the picture.
                  onLoad={(e) => e.currentTarget.classList.remove("bg-fg/[0.07]")}
                  // The box is sized from the known dimensions, not the file: with w-auto it was 0x0 until the file arrived,
                  // so stepping on a slow connection showed a blank screen and no blur placeholder. --fit-w is the screen
                  // minus the container's side padding; keep the two in step. Short screens (a phone in landscape) get a
                  // smaller image so a long caption still fits below it.
                  // bg-fg/[0.07] marks the box while loading (the page's blur placeholder is near-black: invisible here).
                  style={{ width: `min(var(--fit-w), calc(var(--fit-h) * ${shown.width / shown.height}))`, aspectRatio: `${shown.width} / ${shown.height}` }}
                  className={`h-auto max-h-[var(--fit-h)] max-w-full select-none object-contain bg-fg/[0.07] [--fit-h:80dvh] [--fit-w:calc(100vw-2rem)] [@media(max-height:500px)]:[--fit-h:60dvh] ${
                    many ? "md:[--fit-w:calc(100vw-11rem)]" : "md:[--fit-w:calc(100vw-5rem)]"
                  }`}
                />
              </Zoomable>
              {shown.caption && (
                <figcaption
                  key={`caption-${view.index}`} /* a fresh node, so a long caption starts scrolled to the top */ className="relative mt-4 max-h-[25dvh] touch-pan-y overflow-y-auto text-center text-muted transition-opacity duration-200 group-data-[zoomed]/preview:pointer-events-none group-data-[zoomed]/preview:opacity-0 motion-reduce:transition-none">
                  {shown.caption}
                </figcaption>
              )}
            </figure>
            {/* After the figure so the zoomed image (a transformed, later-painted layer otherwise) never covers it. */}
            {/* Reset, only while zoomed (`invisible` also takes it out of the Tab order at 1x). Phones: bottom centre,
                under the thumb, where the caption was (it fades out while zoomed). md+: beside the X (right-6 + 46px X + 8px). */}
            {/* Positioned by a wrapper: HOVER_FILL_LINK carries `relative`, which beats `absolute` on the button itself. */}
            <div data-hidden-at="fit" className="invisible absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-1/2 z-10 -translate-x-1/2 opacity-0 transition-[opacity,visibility] duration-200 group-data-[zoomed]/preview:visible group-data-[zoomed]/preview:opacity-100 motion-reduce:transition-none md:bottom-auto md:left-auto md:right-[4.875rem] md:top-6 md:translate-x-0">
              {/* Keyed so each press remounts it: a tap also opens the tooltip, which would otherwise float for 1.5s over
                  a button that has just faded out. */}
              <Tooltip key={resetKey} label="Reset zoom">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    resetZoom.current?.();
                    setResetKey((k) => k + 1);
                  }}
                  className={`${HOVER_FILL_LINK} flex h-[2.875rem] items-center border border-border bg-bg px-5 text-sm text-muted`}
                >
                  <HoverFill>Reset</HoverFill>
                </button>
              </Tooltip>
            </div>
            <div className="absolute right-4 top-4 z-10 md:right-6 md:top-6" onPointerDown={(e) => (pointerType.current = e.pointerType)}>
              <IconButton
                icon={<X />}
                label="Close"
                onClick={(e) => {
                  // A tap closes in ~80ms, before HoverFill's 200ms rise shows (TapFill sets it on pointerdown): wait
                  // for the fill. Mouse (already filled by hover), keyboard (detail 0) and reduced motion close at once.
                  // No "closing" flag: a second tap just schedules a second close(), a no-op on a closed dialog, and the
                  // page can't be reopened within those 220ms because the dialog still covers it.
                  if (pointerType.current === "mouse" || e.detail === 0 || reduced()) return close();
                  setTimeout(close, FILL_MS);
                }}
              />
            </div>
            {/* After Close in the markup, so Close comes first in the Tab order (focus opens on the dialog itself). Phones: bottom corners (Reset
                sits between them); md+: the side edges. Hidden while zoomed, like the caption; arrow keys still work. */}
            {many &&
              ([[-1, "Previous image", <ChevronLeft key="l" />, "left-4 md:left-6"], [1, "Next image", <ChevronRight key="r" />, "right-4 md:right-6"]] as const).map(
                ([by, label, icon, side]) => (
                  <div
                    key={label}
                    data-hidden-at="zoom"
                    className={`absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-10 bg-bg transition-[opacity,visibility] duration-200 group-data-[zoomed]/preview:invisible group-data-[zoomed]/preview:opacity-0 motion-reduce:transition-none md:bottom-auto md:top-1/2 md:-translate-y-1/2 ${side}`}
                  >
                    <IconButton icon={icon} label={label} onClick={() => step(by)} />
                  </div>
                ),
              )}
            {many && (
              <p aria-live="polite" className="sr-only">
                Image {view.index + 1} of {view.items.length}
              </p>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}

/** Pinch, drag-to-pan, swipe to change picture (touch, at 1x), tap/click to toggle zoom, and trackpad pinch (Chrome/Firefox ctrl+wheel, Safari gesture
 *  events). State lives in closure variables and is written straight to style.transform, so no React render per move.
 *  Mounted only while the dialog is open and keyed by picture, so every open and every picture starts at 1x. */
function Zoomable({
  children,
  resetRef,
  onSwipe,
}: {
  children: ReactNode;
  resetRef: React.RefObject<(() => void) | undefined>;
  onSwipe?: (by: 1 | -1) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current!;
    const dlg = node.closest("dialog")!;
    let s = 1, x = 0, y = 0;

    const apply = (animate: boolean) => {
      s = Math.min(MAX_ZOOM, Math.max(1, s));
      // Edges can't pass the fitted box: at 1x the image is centred and can't move.
      const mx = (node.offsetWidth * (s - 1)) / 2;
      const my = (node.offsetHeight * (s - 1)) / 2;
      x = Math.min(mx, Math.max(-mx, x));
      y = Math.min(my, Math.max(-my, y));
      node.style.transition = animate && !reduced() ? "transform 200ms ease-out" : "none";
      node.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
      node.style.cursor = s > 1 ? "grab" : "zoom-in";
      dlg.toggleAttribute("data-zoomed", s > 1); // fades the caption out and the reset button in
      // A focused control this hides would drop focus to <body>, killing the arrow keys.
      if (document.activeElement?.closest(`[data-hidden-at="${s > 1 ? "zoom" : "fit"}"]`)) dlg.focus();
    };
    // The untransformed centre in viewport coordinates (offset* ignore transforms; the offsetParent is the fixed dialog).
    const centre = () => {
      const p = (node.offsetParent ?? dlg).getBoundingClientRect();
      return [p.left + node.offsetLeft + node.offsetWidth / 2, p.top + node.offsetTop + node.offsetHeight / 2];
    };
    // Zoom to `ns`, keeping the image point under (px, py) — as seen at the baseline (bs, bx, by) — under (qx, qy).
    const zoomTo = (ns: number, px: number, py: number, base = { s, x, y }, qx = px, qy = py, animate = false) => {
      const [cx, cy] = centre();
      ns = Math.min(MAX_ZOOM, Math.max(1, ns));
      x = qx - cx - ((px - cx - base.x) * ns) / base.s;
      y = qy - cy - ((py - cy - base.y) * ns) / base.s;
      s = ns;
      apply(animate);
    };

    const pts = new Map<number, { x: number; y: number }>();
    let pinch: { d: number; mx: number; my: number; s: number; x: number; y: number } | null = null;
    let down = { x: 0, y: 0 };
    let moved = false;
    let multi = false; // a second finger touched during this gesture, so it can't be a swipe
    let onImage = false;
    let closeOnClick = false; // set by a still tap off the image; the click that follows closes
    let lastTap = -Infinity;
    const mid = () => {
      const [a, b] = [...pts.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    };

    // Listeners sit on the whole dialog, so a pinch can start with a finger on the backdrop (a small image leaves most
    // of the screen as backdrop). The X and Reset buttons handle their own clicks, so their presses are skipped.
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element;
      if (target.closest("button")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return; // right/middle click: the context menu, not a zoom
      dlg.setPointerCapture(e.pointerId);
      closeOnClick = false;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 1) {
        down = { x: e.clientX, y: e.clientY };
        moved = false;
        multi = false;
        onImage = node.contains(target);
        if (s > 1) node.style.cursor = "grabbing";
      } else if (pts.size === 2) {
        moved = true; // a pinch is never a tap
        multi = true;
        pinch = { ...mid(), s, x, y };
      }
    };
    const onMove = (e: PointerEvent) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > DRAG_PX) moved = true;
      if (pinch && pts.size === 2) {
        const m = mid();
        zoomTo((pinch.s * m.d) / pinch.d, pinch.mx, pinch.my, pinch, m.mx, m.my);
      } else if (pts.size === 1 && s > 1) {
        x += e.clientX - prev.x;
        y += e.clientY - prev.y;
        apply(false);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return;
      if (pts.size < 2) pinch = null;
      if (pts.size > 0) return;
      apply(false); // restores the grab cursor
      if (e.type !== "pointerup") return;
      const dx = e.clientX - down.x;
      if (onSwipe && !multi && s === 1 && e.pointerType !== "mouse" && Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > 1.5 * Math.abs(e.clientY - down.y)) {
        return onSwipe(dx < 0 ? 1 : -1); // swipe left = next
      }
      // Only a press that didn't move counts as a tap: a pan or pinch never closes or toggles, wherever it is released.
      if (moved) return;
      // Backdrop or caption: close on the click that follows, not here. Closing on pointerup let that click land on the
      // page underneath, and in landscape the image's enlarge button sits there, so the preview reopened at once.
      if (!onImage) return void (closeOnClick = true);
      const now = performance.now();
      if (now - lastTap < DOUBLE_TAP_MS) return;
      lastTap = now;
      zoomTo(s > 1 ? 1 : TAP_ZOOM, e.clientX, e.clientY, { s, x, y }, e.clientX, e.clientY, true);
    };

    // Trackpad pinch arrives as ctrl+wheel in Chrome/Firefox; a plain wheel pans while zoomed. Non-passive, so the page
    // itself doesn't zoom or scroll.
    const onWheel = (e: WheelEvent) => {
      // Firefox reports a mouse wheel in lines (deltaMode 1, ~3 per notch), not pixels.
      const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? dlg.clientHeight : 1;
      if (e.ctrlKey) {
        e.preventDefault();
        zoomTo(s * Math.exp(-e.deltaY * k * 0.01), e.clientX, e.clientY);
      } else if (s > 1) {
        e.preventDefault();
        x -= e.deltaX * k;
        y -= e.deltaY * k;
        apply(false);
      }
    };
    // Safari (macOS trackpad and iOS) sends gesture events. On iOS the pointer handlers already pinch, so only stop
    // the page zoom there; on a Mac trackpad (no pointers down) the gesture drives the zoom.
    let gestureBase = 1;
    type Gesture = Event & { scale: number; clientX: number; clientY: number };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gestureBase = s;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const g = e as Gesture;
      if (pts.size === 0) zoomTo(gestureBase * g.scale, g.clientX, g.clientY);
    };

    apply(false);
    resetRef.current = () => {
      s = 1;
      apply(true);
    };
    const onClick = () => {
      if (!closeOnClick) return;
      closeOnClick = false;
      dlg.close();
    };
    dlg.addEventListener("click", onClick);
    dlg.addEventListener("pointerdown", onDown);
    dlg.addEventListener("pointermove", onMove);
    dlg.addEventListener("pointerup", onUp);
    dlg.addEventListener("pointercancel", onUp);
    dlg.addEventListener("wheel", onWheel, { passive: false });
    dlg.addEventListener("gesturestart", onGestureStart);
    dlg.addEventListener("gesturechange", onGestureChange);
    return () => {
      dlg.removeEventListener("click", onClick);
      dlg.removeEventListener("pointerdown", onDown);
      dlg.removeEventListener("pointermove", onMove);
      dlg.removeEventListener("pointerup", onUp);
      dlg.removeEventListener("pointercancel", onUp);
      dlg.removeEventListener("wheel", onWheel);
      dlg.removeEventListener("gesturestart", onGestureStart);
      dlg.removeEventListener("gesturechange", onGestureChange);
      // The dialog outlives this component: a stale flag made the next open flash Reset and fade the caption in.
      dlg.removeAttribute("data-zoomed");
    };
  }, [resetRef, onSwipe]);

  return (
    <div ref={ref} data-zoom className="flex min-h-0 max-w-full justify-center">
      {children}
    </div>
  );
}
