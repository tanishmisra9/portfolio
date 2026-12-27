"use client";

import Link from "next/link";
import { AnimatePresence, m as motion } from "framer-motion";
import { HOVER_FILL_LINK, HoverFill } from "@/components/ui/hover-fill";
import { Tooltip } from "@/components/ui/tooltip";
import { ThemeToggle } from "@/components/theme-toggle";
import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

type NavItem = { href: string; label: string; tip: string };

const NAV: NavItem[] = [
  { href: "/photos", label: "PHOTOS", tip: "Photography" },
  { href: "/thoughts", label: "THOUGHTS", tip: "Writing" },
  { href: "/quotes", label: "QUOTES", tip: "Lines worth keeping" },
  { href: "/f1", label: "F1", tip: "Formula 1" },
];

/** DOM order — must match home page sections for scroll-spy. */
const SECTION_SCROLL_SPY_IDS = [
  "experience",
  "education",
  "skills",
  "certifications",
  "projects",
  "about",
] as const;

/** Sticky header (h-20) + small buffer so active swaps near where anchors land. */
const SCROLL_SPY_HEADER_OFFSET = 88;

/** "TM" on the home page: eases back to the top, longer from further down. Any touch of the page takes over. */
function glideToTop() {
  const from = window.scrollY;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return window.scrollTo({ top: 0, behavior: "instant" });
  const long = Math.min(1300, 500 + from / 12), stop = new AbortController();
  let start = 0;
  for (const n of ["wheel", "touchstart", "keydown", "mousedown"]) window.addEventListener(n, () => stop.abort(), { passive: true, signal: stop.signal });
  const step = (now: number) => {
    if (stop.signal.aborted) return;
    start ||= now;
    const t = Math.min(1, (now - start) / long);
    window.scrollTo({ top: from * (1 - (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)), behavior: "instant" });
    if (t < 1) requestAnimationFrame(step);
    else stop.abort();
  };
  requestAnimationFrame(step);
}

function resolveNavHref(href: string, pathname: string): string {
  if (href.startsWith("#") && pathname !== "/") {
    return `/${href}`;
  }
  return href;
}

function navItemIsActive(
  item: NavItem,
  activeSectionId: string | null,
  pathname: string,
): boolean {
  if (!item.href.startsWith("#")) {
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  }
  const id = item.href.slice(1);
  return pathname === "/" && activeSectionId === id;
}

/** Viewport-only math. */
function computeActiveSectionId(): string | null {
  if (typeof document === "undefined") return null;
  const line = SCROLL_SPY_HEADER_OFFSET;
  let active: string | null = null;
  for (const id of SECTION_SCROLL_SPY_IDS) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (el.getBoundingClientRect().top <= line) active = id;
  }
  return active;
}

const mobileSpring = {
  type: "spring" as const,
  stiffness: 250,
  damping: 25,
};

const mobileListVariants = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.05, delayChildren: 0.05 },
  },
  exit: {},
};

const mobileItemVariants = {
  hidden: { opacity: 0, y: 100 },
  show: {
    opacity: 1,
    y: 0,
    transition: mobileSpring,
  },
  exit: {
    opacity: 0,
    y: 50,
    transition: mobileSpring,
  },
};

export function SiteHeader() {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);

  const logoHref = pathname === "/" ? "#top" : "/#top";

  // Scroll-spy for the home page's sections. Listens only on "/" (it used to run on every scroll event of every page just
  // to set null), and at most once per frame: computeActiveSectionId reads six section rects.
  useEffect(() => {
    if (pathname !== "/") {
      setActiveSectionId(null);
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      const next = computeActiveSectionId();
      setActiveSectionId((prev) => (prev === next ? prev : next));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("hashchange", schedule);
    };
  }, [pathname]);

  useEffect(() => {
    setMounted(true);
  }, []);

  // The overlay and its toggle are md:hidden; resizing past the breakpoint would leave the lock and inert on with nothing to close them.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const close = (e: MediaQueryListEvent) => e.matches && setMenuOpen(false);
    mq.addEventListener("change", close);
    return () => mq.removeEventListener("change", close);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.querySelector("main")?.setAttribute("inert", "");
    return () => {
      document.documentElement.style.overflow = prev;
      document.querySelector("main")?.removeAttribute("inert");
    };
  }, [menuOpen]);

  const navRef = useRef<HTMLElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);

  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => {
      const el = nav.querySelector<HTMLElement>("[aria-current]");
      // As wide as the word: the link has 1rem of room on each side.
      const room = el ? parseFloat(getComputedStyle(el).paddingLeft) * 2 : 0;
      setPill(el ? { x: el.offsetLeft, w: el.offsetWidth - room } : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [pathname, activeSectionId]);

  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const overlay = document.getElementById("mobile-nav-overlay");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        menuTriggerRef.current?.focus();
        return;
      }
      if (e.key !== "Tab" || !overlay) return;
      const focusable = overlay.querySelectorAll<HTMLElement>(
        'a[href], button, [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    const raf = requestAnimationFrame(() => {
      const firstLink = overlay?.querySelector<HTMLElement>("a[href]");
      firstLink?.focus();
    });
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  // -ml-3 + px-3: the fill box extends past the letter without moving the letter itself.
  const logoClassName = `${HOVER_FILL_LINK} -ml-3 inline-flex items-center justify-center px-3 py-2 font-display text-xl font-bold tracking-tight text-fg`;

  return (
    <>
      {/* The entrance fade is CSS (site-header-in, globals.css), so it starts at first paint. As a Framer `initial` the
          server-rendered header stayed at opacity 0 until hydration, about a second without a nav on a slow phone. */}
      <header
        data-site-header
        data-open={menuOpen || undefined}
        className={`site-header-in relative sticky top-0 border-b border-transparent ${
          menuOpen ? "z-[10001]" : "z-50"
        }`}
      >
        {/* Glass lives on an inner layer so the sticky <header> has no background-color: Safari 26 tints its
            toolbar from a top sticky/fixed element's background-color, and this one fades on theme switch.
            With none, Safari uses <body>, which snaps (app/layout.tsx), and Safari animates its tint itself.
            It is no strip: the page's own color, fading out at the bottom, so what scrolls up is gone before it reaches the
            words (globals.css, "Nav tint"). No backdrop blur: that was the biggest per-frame scroll cost on every page. */}
        <div aria-hidden className="nav-tint pointer-events-none absolute inset-x-0 top-0 -z-10" />
        <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 pl-6 pr-3 sm:pr-4">
          <Link
            href={logoHref}
            onMouseDown={(e) => e.preventDefault()}
            aria-label="Tanish Misra, back to top"
            onClick={(e) => {
              if (pathname !== "/" || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              glideToTop();
            }}
            className={`shrink-0 ${logoClassName}`}
          >
            <HoverFill>TM</HoverFill>
          </Link>

          <div className="flex min-w-0 flex-1 items-center justify-end">
            <nav
              ref={navRef}
              className="relative hidden items-center gap-x-0.5 md:flex md:-mr-1"
              aria-label="Primary"
            >
              {pill && (
                <motion.span
                  aria-hidden
                  className="pointer-events-none absolute bottom-1.5 left-4 h-[1.5px] bg-fg"
                  initial={false}
                  animate={{ x: pill.x, width: pill.w }}
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              {NAV.map((item) => {
                const active = navItemIsActive(
                  item,
                  activeSectionId,
                  pathname,
                );
                return (
                  <Tooltip key={item.label} label={item.tip} className="!static">
                      <Link
                        href={resolveNavHref(item.href, pathname)}
                        aria-current={
                          active
                            ? item.href.startsWith("#")
                              ? "true"
                              : "page"
                            : undefined
                        }
                        onMouseDown={(e) => e.preventDefault()}
                        className={`${HOVER_FILL_LINK} inline-flex items-center justify-center px-4 py-3 text-sm font-normal uppercase tracking-wide text-fg`}
                      >
                        <HoverFill>{item.label}</HoverFill>
                      </Link>
                  </Tooltip>
                );
              })}
            </nav>

            <ThemeToggle className="md:ml-10" />

            <Tooltip label={menuOpen ? "Close the menu" : "Show all pages"} align="end" className="md:hidden">
              <button
                ref={menuTriggerRef}
                type="button"
                className="flex shrink-0 items-center justify-center rounded-md p-2 text-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/70"
                aria-expanded={menuOpen}
                aria-controls="mobile-nav-overlay"
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                onClick={() => setMenuOpen((o) => !o)}
              >
                <span className="relative grid h-6 w-6 shrink-0 place-items-center">
                  <motion.span
                    aria-hidden
                    style={{ gridArea: "1 / 1" }}
                    className="flex items-center justify-center"
                    initial={false}
                    animate={{ opacity: menuOpen ? 0 : 1 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                  >
                    <Menu className="h-6 w-6" />
                  </motion.span>
                  <motion.span
                    aria-hidden
                    style={{ gridArea: "1 / 1" }}
                    className="flex items-center justify-center"
                    initial={false}
                    animate={{ opacity: menuOpen ? 1 : 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                  >
                    <X className="h-6 w-6" />
                  </motion.span>
                </span>
              </button>
            </Tooltip>
          </div>
        </div>
      </header>

      {mounted
        ? createPortal(
            <AnimatePresence>
              {menuOpen ? (
                <motion.div
                  key="mobile-nav-overlay"
                  id="mobile-nav-overlay"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Navigation"
                  className="fixed inset-0 z-[10000] pt-20 flex flex-col bg-surface-strong md:hidden"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.4 }}
                >
                  <motion.ul
                    className="list-none grow flex flex-col items-center justify-center gap-8 px-6"
                    variants={mobileListVariants}
                    initial="hidden"
                    animate="show"
                    exit="hidden"
                    aria-label="Mobile sections"
                  >
                    {NAV.map((item) => {
                      const active = navItemIsActive(
                        item,
                        activeSectionId,
                        pathname,
                      );
                      return (
                        <motion.li
                          key={item.label}
                          variants={mobileItemVariants}
                        >
                          <Link
                            href={resolveNavHref(item.href, pathname)}
                            aria-current={
                              active
                                ? item.href.startsWith("#")
                                  ? "true"
                                  : "page"
                                : undefined
                            }
                            onMouseDown={(e) => e.preventDefault()}
                            className={[
                              "block py-1 text-center font-display text-4xl font-extrabold uppercase tracking-tight transition-colors",
                              active
                                ? "text-fg underline decoration-fg/30 decoration-1 underline-offset-[0.4em]"
                                : "text-dim hover:text-fg",
                            ].join(" ")}
                            onClick={closeMenu}
                          >
                            {item.label}
                          </Link>
                        </motion.li>
                      );
                    })}
                  </motion.ul>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </>
  );
}
