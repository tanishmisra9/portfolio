import { clamp, easeOut, part, smooth } from "./math";
import { show, topIn, type Stage } from "./stage";

/**
 * How text arrives and leaves, everywhere the same: lines come up with the scroll and settle, keep drifting slowly while
 * you read, and leave at the pace of the scroll, the top one a touch sooner. Sentences arrive word by word, and several
 * paragraphs as one: top to bottom in reading order, then whatever is under them.
 */
interface Line {
  el: HTMLElement;
  i: number;
  /** Later start and later end than its section, in screens. */
  from: number;
  to: number;
  words: HTMLElement[] | null;
  /** Distance from the menu bar. */
  gap: number;
}

export interface Lines {
  layout(): void;
  draw(a: number, b: number): boolean;
}

export function createLines(s: Stage, section: HTMLElement, rise?: number): Lines {
  const lines: Line[] = [...section.querySelectorAll<HTMLElement>("[data-line]")].map((el, i) => ({
    el,
    i,
    from: Number(el.dataset.from ?? i * 0.05),
    to: Number(el.dataset.to ?? 0),
    words: el.hasAttribute("data-words") ? [...el.querySelectorAll<HTMLElement>("[data-word]")] : null,
    gap: 0,
  }));
  const paragraphs = lines.filter((l) => l.words && !l.el.dataset.from && !l.el.dataset.to);
  const together = paragraphs.length > 1, pace = together ? 0.5 / paragraphs.reduce((n, l) => n + l.words!.length, 0) : 0.026, each = together ? 0.14 : 0.24;
  if (together) {
    let next = paragraphs[0].from;
    for (const l of lines.slice(paragraphs[0].i)) {
      l.from = next;
      next += (l.words?.length ?? 0) * pace;
    }
  }
  return {
    layout() {
      for (const l of lines) l.gap = topIn(l.el, section) - s.nav;
    },
    draw(a, b) {
      const { r, H, still } = s;
      if (!show(section, r > a && r < b)) return false;
      for (const { el, i, from, to, words, gap } of lines) {
        const A = a + from;
        const Q = to ? a + to : b;
        const t = part(r, A, A + 0.34), q = part(r, Q - 0.27, Q);
        const up = (1 - t) ** 2 * (words ? 0.06 : (rise ?? 0.13 + 0.02 * Math.min(i, 5)));
        const drift = 0.036 * (part(r, A, Q - 0.27) - 0.5);
        const leave = (to ? 0.05 : 0.26) * q ** 1.6 * (i === 0 ? 1.25 : i === 1 ? 1.12 : 1);
        const y = still ? 0 : (up - drift - leave) * H;
        // A line has faded out by the time its top would meet the menu bar. One that rests close to it (`rest`: where it is
        // when it starts to leave, after the drift) fades while it slides behind, or it would blink out.
        const rest = gap - 0.018 * H, clear = q > 0 ? smooth(part(gap + y, Math.min(0, rest - H * 0.05), Math.min(rest, H * 0.09))) : 1;
        show(el, r >= A && r < Q);
        el.style.opacity = String((words ? 1 : smooth(clamp(t * 1.6))) * (1 - smooth(part(q, 0.25, 0.82))) * clear);
        el.style.transform = still ? "" : `translateY(${y.toFixed(1)}px)`;
        words?.forEach((w, j) => raise(w, still ? 1 : easeOut(part(r, A + 0.12 + j * pace, A + 0.12 + each + j * pace)), 0.42));
      }
      return true;
    },
  };
}

/** `k` 0: not there yet, a little low. 1: in place. */
export function raise(el: HTMLElement, k: number, from: number) {
  el.style.opacity = String(k);
  el.style.transform = k < 1 ? `translateY(${((1 - k) * from).toFixed(3)}em)` : "";
}

/** From the projects on, headings and entries arrive the same way: big words one by one, then the smaller lines. */
export interface Arrival {
  /** 0 to 1, how far it has come. */
  t: number;
  to(t: number): void;
}
export function createArrival(s: Stage, big: HTMLElement[], small: HTMLElement[]): Arrival {
  const words = big.flatMap((e) => [...e.querySelectorAll<HTMLElement>("[data-word]")]);
  const n = words.length, m = small.length;
  const me: Arrival = {
    t: -1,
    to(t) {
      t = s.still ? 1 : Math.round(t * 500) / 500;
      if (me.t === t) return;
      me.t = t;
      words.forEach((w, i) => raise(w, easeOut(part(t, (0.42 * i) / n, (0.42 * i) / n + 0.5)), 0.5));
      small.forEach((e, i) => raise(e, easeOut(part(t, 0.3 + (0.25 * i) / m, 0.75 + (0.25 * i) / m)), 0.9));
    },
  };
  return me;
}

/** A word that changes: the old one leaves upward, the new one follows it in, and the rest of the line makes room. */
export function createSwap(s: Stage, box: HTMLElement) {
  let shown: string | null = null;
  /** Again after a late font: the word it was measured for has other letters now. */
  const measure = () => {
    const word = box.lastElementChild as HTMLElement | null;
    if (word) box.style.width = `${word.offsetWidth / parseFloat(getComputedStyle(box).fontSize)}em`;
  };
  const to = (text: string) => {
    if (shown === text) return;
    const first = shown === null, old = box.lastElementChild as HTMLElement | null;
    shown = text;
    const next = document.createElement("span");
    next.textContent = text;
    if (first || s.still || !old) box.replaceChildren(next);
    else {
      while (box.children.length > 1) box.firstElementChild?.remove();
      box.append(next);
      old.style.position = "absolute";
      old.style.left = "0";
      const how: KeyframeAnimationOptions = { duration: 420, easing: "cubic-bezier(.2,.7,.2,1)", fill: "both" };
      old.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-.35em)" }], { ...how, duration: 260 }).onfinish = () => old.remove();
      next.animate([{ opacity: 0, transform: "translateY(.4em)" }, { opacity: 1, transform: "none" }], { ...how, delay: 90 });
    }
    measure();
  };
  return { to, measure };
}
