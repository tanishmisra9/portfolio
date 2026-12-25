"use client";

import { ArrowUp, Menu, Volume2, VolumeX, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Tooltip } from "@/components/ui/tooltip";
import type { Engine } from "./engine";
import type { StopId } from "./engine/timeline";

export interface Section {
  id: string;
  label: string;
}

// Quotes has four fonts of its own. Fetching the page ahead would download them here, for nothing.
const PAGES: { href: string; label: string; tip: string; prefetch?: false }[] = [
  { href: "/photos", label: "Photos", tip: "Photography" },
  { href: "/thoughts", label: "Thoughts", tip: "Writing" },
  { href: "/quotes", label: "Quotes", tip: "Lines worth keeping", prefetch: false },
  { href: "/f1", label: "F1", tip: "Formula 1" },
];
const SOUND_KEY = "sound";
const saved = () => {
  try {
    return localStorage.getItem(SOUND_KEY) === "on";
  } catch {
    return false;
  }
};
// Safari puts its focus ring on a clicked link or button. Tab still works.
const noMouseFocus = { onMouseDown: (e: MouseEvent) => e.preventDefault() };

/**
 * The site's menu bar, for this page: the same places and sizes, plus a speaker, and colors taken from the scene behind it.
 * The engine writes those straight to the elements marked `data-bar-word`.
 */
export function HomeHeader({ sections, resume, above, engine, onSound }: { sections: Section[]; resume?: string; above: string | null; engine: RefObject<Engine | null>; onSound: (on: boolean, pressed: boolean) => void }) {
  const [open, setOpen] = useState(false), [sound, setSound] = useState(false);
  const menu = useRef<HTMLElement>(null), menuButton = useRef<HTMLButtonElement>(null), soundButton = useRef<HTMLButtonElement>(null), up = useRef<HTMLButtonElement>(null);
  // Keeps its words while it fades out.
  const [offered, setOffered] = useState("");
  if (above && above !== offered) setOffered(above);

  /* The choice is kept, but a browser only lets sound start after a tap, so on a return visit the first one wakes it. */
  useEffect(() => {
    if (!saved()) return;
    setSound(true);
    const names = ["click", "touchend", "keydown"] as const, stop = new AbortController();
    for (const n of names) addEventListener(n, (e) => {
      stop.abort();
      if (!soundButton.current?.contains(e.target as Node)) onSound(true, false);
    }, { capture: true, signal: stop.signal });
    return () => stop.abort();
  }, [onSound]);
  const toggleSound = () => {
    const on = !sound;
    setSound(on);
    onSound(on, true);
    try {
      localStorage.setItem(SOUND_KEY, on ? "on" : "off");
    } catch {
      // Private windows may refuse. The button still works for this visit.
    }
  };

  useEffect(() => {
    if (!open) return;
    const page = document.documentElement, before = page.style.overflow, main = document.getElementById("main-content"), button = menuButton.current;
    page.style.overflow = "hidden";
    main?.setAttribute("inert", "");
    menu.current?.querySelector<HTMLElement>("a")?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button?.focus();
      }
      // The bar and the menu are one ring: Tab goes from the last entry back to the logo.
      if (e.key !== "Tab" || !menu.current) return;
      const all = [...menu.current.parentElement!.querySelectorAll<HTMLElement>("a[href],button")].filter((x) => x.tabIndex >= 0 && x.offsetWidth > 0), end = e.shiftKey ? all[0] : all[all.length - 1];
      if (document.activeElement !== end) return;
      e.preventDefault();
      (e.shiftKey ? all[all.length - 1] : all[0]).focus();
    };
    addEventListener("keydown", onKey);
    return () => {
      page.style.overflow = before;
      main?.removeAttribute("inert");
      removeEventListener("keydown", onKey);
    };
  }, [open]);

  /* In the middle of the bar where its whole label is clear of the links. If not, just the arrow, beside the logo. */
  useLayoutEffect(() => {
    const b = up.current, bar = b?.closest("header");
    if (!b || !bar || !offered) return;
    const fit = () => {
      b.removeAttribute("data-small");
      b.style.left = "";
      const left = bar.querySelector("[data-bar-end]")!.getBoundingClientRect().left, right = bar.querySelector("[data-bar-logo]")!.getBoundingClientRect().right, half = b.offsetWidth / 2, middle = bar.clientWidth / 2;
      if (middle + half + 8 <= left && middle - half - 8 >= right) return;
      b.setAttribute("data-small", "");
      b.style.left = `${right + 2}px`;
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(bar);
    return () => watch.disconnect();
  }, [offered]);

  /** Jumps under a cover when the engine runs. Without it these are plain links. */
  const go = (id: StopId) => (e: MouseEvent) => {
    setOpen(false);
    if (!engine.current || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    engine.current.jump(id);
    history.pushState(null, "", id === "top" ? location.pathname : `#${id}`);
  };

  return (
    <div data-el="dock">
      <header data-el="bar" data-open={open || undefined}>
        <Tooltip label="Back to the start" align="start">
          <a href="#top" data-bar-logo data-bar-word aria-label="Tanish Misra, back to top" onClick={go("top")} {...noMouseFocus}>
            TM
          </a>
        </Tooltip>
        <div data-bar-up data-on={above && !open ? "" : undefined}>
          <button ref={up} type="button" tabIndex={above && !open ? 0 : -1} aria-hidden={!above || open} aria-label={`Back up to ${offered}`} data-back-up onClick={() => engine.current?.up()} {...noMouseFocus}>
            <ArrowUp aria-hidden />
            <span>{offered}</span>
          </button>
        </div>
        <div data-bar-end>
          <nav aria-label="Site">
            {PAGES.map((p) => (
              <Tooltip key={p.href} label={p.tip}>
                <Link href={p.href} prefetch={p.prefetch} data-bar-word {...noMouseFocus}>
                  {p.label}
                </Link>
              </Tooltip>
            ))}
            {resume && (
              <Tooltip label="Download PDF">
                <a href={resume} data-bar-word {...noMouseFocus}>
                  Resume
                </a>
              </Tooltip>
            )}
          </nav>
          <Tooltip label={sound ? "Mute this page" : "Hear this page as you scroll"} align="end">
            <button ref={soundButton} type="button" data-bar-word aria-pressed={sound} aria-label="Sound" onClick={toggleSound} {...noMouseFocus}>
              {sound ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
            </button>
          </Tooltip>
          <span data-bar-word>
            <ThemeToggle cover={() => engine.current?.color()} />
          </span>
          <Tooltip label={open ? "Back to the page" : "All sections and pages"} align="end">
            <button ref={menuButton} type="button" data-bar-word aria-expanded={open} aria-controls="home-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)} {...noMouseFocus}>
              {open ? <X aria-hidden /> : <Menu aria-hidden />}
            </button>
          </Tooltip>
        </div>
      </header>
      <nav ref={menu} id="home-menu" data-el="menu" aria-label="Menu" hidden={!open}>
        <div>
          {sections.map((x) => (
            <a key={x.id} href={`#${x.id}`} onClick={go(x.id as StopId)}>
              {x.label}
            </a>
          ))}
        </div>
        <div>
          {resume && <a href={resume}>Resume</a>}
          {PAGES.map((p) => (
            <Link key={p.href} href={p.href} prefetch={p.prefetch}>
              {p.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
