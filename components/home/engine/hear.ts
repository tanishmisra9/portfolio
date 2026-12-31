import { away, burn, leaving, SPIN, type Drive } from "./drive";
import { GLIDE, gliding } from "@/lib/glide";
import { clamp, easeInOut, easeOut, mix, part, smooth } from "./math";
import type { Arrival } from "./reveal";
import type { Liquid } from "./scenes/liquid";
import { unrest, type NameScene } from "./scenes/name";
import type { Pile } from "./scenes/pile";
import type { SkillsScene } from "./scenes/skills";
import type { Figure } from "./scenes/telogify";
import { loop, retry, wallTime } from "./scenes/toyota";
import type { Sound } from "./sound";
import type { Stage } from "./stage";
import type { Deep } from "./gl";
import { F, HEAD, Z } from "./timeline";

export interface Heard {
  drive: Drive;
  name: NameScene;
  liquid: Liquid;
  pile: Pile;
  figures: Figure[];
  skills: SkillsScene;
  footerText: Arrival;
}

/**
 * When each sound plays. Three rules: a sound always comes from something you can
 * see moving, its strength is the strength of that movement, and when the scroll rests everything that lasts dies away,
 * except the crackle of the candle and the car: the flame goes on burning, and the engine idles.
 * Nothing sounds during a jump.
 */
export function createHearing(s: Stage, h: Heard, signal: AbortSignal) {
  let ac: AudioContext | null = null, sound: Sound | null = null, building = false, closed = false;
  const was = new Map<string, number>();
  let quiet = true, seen = 0, rest = 9, lastBell = -99, crowd = 0, ride = 0;

  /** 1 when `v` has just risen past `at`, -1 when it has just dropped back below it. */
  const pass = (id: string, v: number, at: number) => {
    const now = v >= at ? 1 : 0, before = was.get(id);
    was.set(id, now);
    return before === undefined || quiet ? 0 : now - before;
  };
  /** The number that just changed, or null. */
  const turned = (id: string, v: number) => {
    const before = was.get(id);
    was.set(id, v);
    return before === undefined || quiet || before === v ? null : v;
  };
  const playing = () => (ac?.state === "running" ? sound : null);

  return {
    /** Still has something to fade out. */
    get busy() {
      return !!playing()?.sounding;
    },
    /**
     * There is no button: the first click, tap or key press on the page starts it, because browsers allow no sound before
     * one. Called for every one of them, so it also comes back after a phone call has taken the sound away.
     */
    async wake() {
      if (closed || document.hidden || navigator.userActivation?.hasBeenActive === false) return;
      // The context has to start inside the press itself. What it plays can load after that.
      ac ??= new AudioContext();
      if (ac.state !== "running") ac.resume().catch(() => {});
      if (sound || building) return;
      building = true;
      try {
        const made = await (await import("./sound")).createSound(ac, signal);
        if (closed) return;
        sound = made;
        made.fade(true);
        s.kick();
      } catch (e) {
        if (!closed) console.warn("home: no sound", e);
      } finally {
        building = false;
      }
    },
    /** A click or tap that nothing else answers: on a link or a button, and everywhere after the opening names. `x`: -1 to 1. */
    tap(x: number) {
      playing()?.hit("tap", { gain: 0.22, x, every: 0.05, room: 0.25 });
    },
    sleep(hidden: boolean) {
      (hidden ? ac?.suspend() : ac?.resume())?.catch(() => {});
    },
    hush() {
      playing()?.hush();
    },
    close() {
      closed = true;
      void ac?.close();
    },
    /** One frame. */
    step(dt: number, deep: Deep | null) {
      const { knock } = h.pile, hits = { ...knock }, out = playing(), moved = Math.abs(s.r - seen);
      seen = s.r;
      knock.v = 0;
      knock.silent = false;
      const { touch: pool } = h.name, poked = pool.knock, pulse = pool.pulse;
      pool.knock = 0;
      pool.pulse = null;
      if (!out) {
        quiet = true;
        rest = 9;
        return;
      }
      const { u, r, f, dr, still, wide, time, tl, H, W } = s, { hit, bed } = out, { liquid } = h, speed = Math.abs(dr) / dt;
      // Not by `dr`: a jump places the page before the next frame, and leaves nothing of it there.
      // A glide (back to the top, or to the section above) passes everything too fast to be heard one by one: that was a
      // smear of cut-off sounds. All of it is still, and one long breath, as long as the way, stands for it.
      quiet = moved > 0.4 || !!gliding;
      if (gliding && !ride) hit("glide", { gain: 0.13, rate: GLIDE / gliding, room: 0.8 });
      ride = gliding;
      rest = Math.abs(dr) > 0.0006 ? 0 : rest + dt;
      const awake = quiet ? 0 : 1 - smooth(part(rest, 1.1, 2.6)), go = leaving(f), open = quiet ? 0 : 1;

      // The names: thick liquid, as loud as its skin is moving, and one low note when they touch and when the drop falls away.
      const skin = r < HEAD + 0.05 ? unrest(h.name.skin) : 0, melted = smooth(part(r, 0.2, 0.42)) * (1 - part(r, 0.68, HEAD));
      // A finger or mouse in the pool is heard too, scrolling or not.
      bed("goo", Math.max(melted * awake * (0.1 + 0.9 * part(skin + speed * 0.3, 0.15, 1.4)) * 1.1, open * pool.stir * 0.9), mix(0.8, 1.12, part(skin, 0.1, 1.5)));
      const touch = pass("touch", r, 0.27), fall = pass("fall", r, 0.66);
      if (touch) hit("blup", { gain: touch > 0 ? 0.42 : 0.24, rate: touch > 0 ? 1 : 1.25 });
      if (fall) hit(fall > 0 ? "blup" : "drop", { gain: fall > 0 ? 0.36 : 0.16, rate: fall > 0 ? 0.8 : 1 });
      // A press on the names: one low, short swell, from where it was.
      if (pulse !== null) hit("pulse", { gain: 0.3, x: pulse, every: 0.12, room: 0.5 });
      // A click is a deep one, a touch of the surface a small one. The wall that follows is silent.
      if (poked) hit(poked > 0.7 ? "blup" : "drop", { gain: poked > 0.7 ? 0.45 : 0.22, every: 0.12 });

      // The car: the engine fades up once the zoom has opened, and idles when the scroll rests.
      const near = part(f, F.zoom[1] - 0.02, F.zoom[1] + 0.4), gone = part(away(go), 0.35, 1.45), run = deep?.parts.car ? near * (1 - gone) * (u < 5 ? 1 : 0) : 0;
      const spin = smooth(part(f, SPIN.from - 0.1, 3.3)) * (1 - smooth(part(go, 0, 0.75))), smoking = burn(go), { heat } = h.drive;
      const pull = clamp(Math.max(smoking, heat * 0.75 * (0.4 + 0.6 * spin), part(go, 0.45, 0.7))), fade = 1 - smooth(part(rest, smoking > 0.3 ? 2.4 : 1.4, smoking > 0.3 ? 4.2 : 3.2)), swing = still ? 0 : Math.sin(time * 10.5);
      const revs = clamp(mix(0.1 + 0.42 * heat * mix(0.4, 1, spin) + 0.05 * Math.sin(f * 9) * spin, 0.8 + 0.035 * swing, smoking) + (1 - smoking) * part(go, 0.5, 1) * 0.62 * (1 - gone * 0.35));
      // Without motion no frames follow to wind it down, so it is at idle from the start.
      const live = still ? 0 : fade;
      out.engine(open * run * mix(0.04, 0.05 + 0.1 * pull, live), mix(0.08, revs, live), mix(0.12, mix(0.12, 1, pull), live) * mix(0.35, 1, near), swing * 0.12 * smoking * live, live === 0);
      bed("squeal", run * Math.max(spin * part(heat, 0.25, 0.9) * 0.2, smoking * (0.24 + 0.06 * swing)) * (smoking > 0.3 ? fade * open : awake), mix(0.86 + 0.16 * heat, 1.12 + 0.03 * swing, smoking), 0.06);
      bed("rush", part(go, 0.55, 0.8) * (1 - gone) * clamp(speed / 1.5) * awake * 0.4, mix(0.8, 1.5, go), 0.12);

      // Figures: the same single note for every one, once its first digit can be read (at the very start it was early).
      h.figures.forEach((o, i) => {
        if (turned(`figure${i}`, o.k >= 0.2 ? 1 : 0) && o.k < 1) hit("count", { gain: 0.2, take: 0, every: 0.12, room: 0.6 });
      });

      // Ice: only knocks that really happened, the hardest one of each frame. A crowd of them gets quieter, not louder.
      crowd = Math.max(0, crowd - dt * 7);
      const force = part(hits.v / H, 0.3, 1.7);
      if (hits.v && !hits.silent && !quiet && !liquid.homeward && force > 0.03) {
        hit("ice", { gain: (0.07 + 0.3 * force) / (1 + crowd * 0.35), rate: mix(1.04, 0.95, force) * (0.985 + 0.03 * Math.random()), x: (hits.x / W - 0.5) * 2, every: 0.042, room: 0.6 });
        crowd += 1;
      }
      // Coffee: a real pour, as loud as the level is moving, a little higher as the glass fills. Under the surface it is
      // only quieter: slowed down it was a roar, and bubbles made it sound like drinking.
      const pouring = (u > Z.coffee[0] - 0.4 && u < Z.coffee[1]) || liquid.homeward ? 1 : 0, under = part(-liquid.top, 0, 0.5), last = 1 - part(u, 7.6, 8);
      bed("pour", pouring * clamp(Math.abs(liquid.v) / 1.6) * last * mix(0.4, 0.13, under) * open, 0.9 + 0.22 * clamp(liquid.amount), 0.14);

      // The candle: a match, then the crackle. Going out is silent.
      const [k0] = tl.hold.candle, leave = part(u, ...Z.stream), lit = pass("lit", r, k0 - 0.03), snuffed = pass("out", leave, 0.16), side = wide ? 0.4 : 0;
      // Scrolling back lights it again.
      if (lit > 0 || snuffed < 0) hit("light", { gain: lit > 0 ? 0.28 : 0.16, x: side });
      bed("crackle", easeOut(part(r, k0 - 0.03, k0 + 0.38)) * (1 - smooth(part(leave, 0.02, 0.3))) * open * (u < 13 ? 1 : 0) * 0.35, 1, 0.25);

      // The car screen: a soft tone as the button presses itself. On the wall, the one test that fails and then passes.
      const grid = easeInOut(part(u, ...Z.grid)), clock = loop(s), press = turned("press", still ? 0 : Math.floor(clock + 0.64) % 3), tests = wallTime(s), again = retry(wide);
      if (press !== null && smooth(part(u, ...Z.dash)) > 0.8 && grid < 0.1 && awake > 0.5) hit("press", { gain: 0.24, take: Math.floor(clock), x: wide ? 0.35 : 0 });
      if (pass("fails", tests, again.fails + 0.03) > 0 && grid > 0.5) hit("fail", { gain: 0.26, x: wide ? 0.3 : 0 });
      if (pass("passes", tests, again.passes + 0.03) > 0 && grid > 0.5) hit("pass", { gain: 0.26, x: wide ? 0.3 : 0 });

      // The keyboard: a group goes down together, so it is one press. Your own finger is the same press, a little louder.
      const keys = deep?.parts.keys, group = keys ? turned("group", h.skills.group) : null, finger = turned("finger", h.skills.finger);
      if (group !== null && group >= 0) hit("key", { gain: 0.3, room: 0.4 });
      const key = finger !== null && finger >= 0 ? keys?.states[finger] : undefined;
      if (key && keys) hit("key", { gain: 0.36, x: clamp(key.x / (keys.width / 2), -1, 1) * 0.4, room: 0.4 });

      // The contact lines land on one low chord. A sheet sliding over is silent, and so is the arrival of the photos.
      if (pass("footer", h.footerText.t, 0.35) > 0 && time - lastBell > 15) {
        lastBell = time;
        hit("bell", { gain: 0.15, room: 0.9 });
      }
    },
  };
}
export type Hearing = ReturnType<typeof createHearing>;
