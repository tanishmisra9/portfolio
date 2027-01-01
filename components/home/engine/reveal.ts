import { clamp, easeOut, part, setOff, smooth } from "./math";
import { show, topIn, type Stage } from "./stage";

/**
 * How text arrives and leaves, everywhere the same: lines come up with the scroll and settle, keep drifting slowly while
 * you read, and scroll off the top as they are. Sentences arrive word by word, and several
 * paragraphs as one: top to bottom in reading order, then whatever is under them.
 */
interface Line {
  el: HTMLElement;
  i: number;
  /** Later start than its section, and an end before it, in screens. */
  from: number;
  to: number;
  words: HTMLElement[] | null;
  top: number;
  height: number;
}

export interface Lines {
  layout(): void;
  /** From `a` it arrives, at `b` it goes. */
  draw(a: number, b: number): boolean;
}

/** `span`: a sentence has set off within this much scroll, however long it is. */
export function createLines(s: Stage, section: HTMLElement, rise?: number, span = 0.36): Lines {
  const lines: Line[] = [...section.querySelectorAll<HTMLElement>("[data-line]")].map((el, i) => ({
    el,
    i,
    from: Number(el.dataset.from ?? i * 0.05),
    to: Number(el.dataset.to ?? 0),
    words: el.hasAttribute("data-words") ? [...el.querySelectorAll<HTMLElement>("[data-word]")] : null,
    top: 0,
    height: 0,
  }));
  const paragraphs = lines.filter((l) => l.words && !l.el.dataset.from && !l.el.dataset.to);
  const together = paragraphs.length > 1, pace = together ? 0.5 / paragraphs.reduce((n, l) => n + l.words!.length, 0) : Math.min(0.026, span / Math.max(1, ...lines.map((l) => l.words?.length ?? 0))), each = together ? 0.14 : 0.24;
  if (together) {
    let next = paragraphs[0].from;
    for (const l of lines.slice(paragraphs[0].i)) {
      l.from = next;
      next += (l.words?.length ?? 0) * pace;
    }
  }
  return {
    layout() {
      for (const l of lines) [l.top, l.height] = [topIn(l.el, section), l.el.offsetHeight];
    },
    draw(a, b) {
      const { r, H, still } = s;
      if (!show(section, r > a && r < b + (still ? 0.13 : 1.3))) return false;
      for (const { el, i, from, to, words, top, height } of lines) {
        const A = a + from, t = part(r, A, A + 0.34);
        const up = (1 - t) ** 2 * (words ? 0.06 : (rise ?? 0.13 + 0.02 * Math.min(i, 5)));
        // It never stands still while you read, and then goes with the scroll, off the top.
        const gone = 0.1 * clamp((r - a) / (b - a)) - 0.018 + setOff(r - b, 0.25);
        // One that makes room for another in the same place cannot scroll away, so it fades.
        const q = to ? part(r, a + to - 0.4, a + to) : still ? part(r, b - 0.14, b + 0.13) : 0;
        const y = still ? 0 : (up - gone - 0.05 * q ** 1.6) * H;
        show(el, r >= A && q < 1 && top + y > -height);
        el.style.opacity = String((words ? 1 : smooth(clamp(t * 1.6))) * (1 - smooth(q)));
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
