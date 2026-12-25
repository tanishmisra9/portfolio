import { clamp, easeInOut, easeOut, glide, mix, part, smooth, TAU } from "./math";
import { F } from "./timeline";
import type { Stage } from "./stage";

/**
 * How the car moves, as plain numbers of the F1 clock `f`. The 3D scene draws them and the sound listens to them.
 * It drives in nose up, turns once round a point just ahead of the cockpit, and leaves by the top.
 */
export const SPIN = { x: 0.5, z: 1, from: 2.86, turns: 1, rearX: 0.85, rearZ: -1.75, yaw: -Math.PI };

/** How far round it is. It is still turning when it starts to pull away, so the two read as one move. */
export const angleAt = (f: number) => SPIN.turns * TAU * glide(part(f, SPIN.from, F.go[0] + 0.2), 0.3);
/** The circle never lands in the same place twice. */
export const wander = (a: number): [number, number] => {
  const k = part(a, 0, 2);
  return [0.16 * Math.sin(a * 0.43) * k, 0.13 * Math.sin(a * 0.31 + 0.4) * k];
};
export const leaving = (f: number) => part(f, ...F.go);
/** How far up the screen it has gone, in screens. */
export const away = (go: number) => part(go, 0.4, 1) ** 1.8 * 1.75 - Math.sin(part(go, 0, 0.46) * Math.PI) * 0.03;
/** Full throttle on the spot before it goes: the rear tires spin and the tail steps from side to side, by the clock. */
export const burn = (go: number) => smooth(part(go, 0.05, 0.2)) * (1 - smooth(part(go, 0.5, 0.8)));
/** Once it moves, the last swings of the tail follow the scroll, and the rubber on the floor follows them. */
export const snake = (go: number) => {
  const t = part(go, 0.4, 0.86);
  return 0.085 * Math.sin(t * TAU * 1.5) * (1 - t);
};
export const tail = (go: number, time: number, still: boolean) =>
  snake(go) + (still ? 0 : burn(go) * (1 - part(go, 0.4, 0.52)) * (0.062 * Math.sin(time * 10.5) + 0.026 * Math.sin(time * 17.3 + 1)));

/** What the drawn letters, the car and Telogify share about it leaving. */
export interface Drive {
  /** How hard you are scrolling, 0 to 1, and how far the tail has stepped out because of it. */
  heat: number;
  slip: number;
  /** How far up the floor the letters have been wiped off, 0 to over 1. */
  wake: number;
  /** Turned by hand. `turnTo` is where the finger wants it. */
  turnTo: number;
  turn: number;
  step(dt: number): void;
}

export function createDrive(s: Stage): Drive {
  let slipSpeed = 0;
  const me: Drive = {
    heat: 0,
    slip: 0,
    wake: 0,
    turnTo: 0,
    turn: 0,
    step(dt) {
      if (s.still) {
        me.heat = me.slip = slipSpeed = 0;
        me.turn = me.turnTo;
        return;
      }
      me.heat += (clamp(Math.abs(s.dr) / dt / 1.6) - me.heat) * (1 - Math.exp(-dt * (Math.abs(s.dr) > 0.002 ? 9 : 3)));
      slipSpeed += (clamp(s.dr / dt, -3, 3) * 7 - me.slip * 46 - slipSpeed * 6.5) * dt;
      me.slip += slipSpeed * dt;
      me.turn += (me.turnTo - me.turn) * (1 - Math.exp(-dt * 9.75));
    },
  };
  return me;
}

/** Where on the screen the car is: `y` in views from its middle, before it leaves. */
export const entering = (f: number) => {
  const t = part(f, ...F.enter);
  return { settle: smooth(part(t, 0, 0.8)), level: easeInOut(part(t, 0.18, 1)) };
};
export const lettersIn = (f: number) => easeOut(part(f, 2, 3));
export const lettersSize = (f: number) => mix(1.5, 1, easeOut(part(f, 1.6, 3.05)));
