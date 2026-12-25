import { clamp, mix, part, seeded, smooth, TAU } from "../math";
import { sheet, type Ctx } from "../stage";

type P3 = [number, number, number];

/** The corners of a cube, and its six faces. */
export const CORNERS: P3[] = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z): P3 => [x, y, z])));
export const FACES = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];

/** Turns a point round two axes and puts it on the page. The third number is how near it is. */
export const turner = (x: number, y: number, s: number, a: number, b: number) => {
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  return ([X, Y, Z]: readonly number[]): P3 => {
    const x1 = X * ca + Z * sa, z1 = -X * sa + Z * ca;
    return [x + x1 * s, y + (Y * cb - z1 * sb) * s, Y * sb + z1 * cb];
  };
};

/* What is trapped in the ice: strings of air bubbles running out from its heart, and a couple of cracks. They sit at real
   depths, so they slide against the faces as the cube turns. */
const AIR = Array.from({ length: 34 }, (_, i) => {
  const n = i % 9, q = 0.16 + 0.74 * seeded(i + 500), a = seeded(n + 520) * TAU, b = Math.acos(2 * seeded(n + 540) - 1), off = (k: number) => (seeded(i * 3 + k + 560) - 0.5) * 0.16;
  const l = 1 / Math.max(Math.abs(Math.sin(b) * Math.cos(a)), Math.abs(Math.cos(b)), Math.abs(Math.sin(b) * Math.sin(a)), 0.75);
  return [Math.sin(b) * Math.cos(a) * q * l * 0.86 + off(0), Math.cos(b) * q * l * 0.86 + off(1), Math.sin(b) * Math.sin(a) * q * l * 0.86 + off(2), 0.016 + 0.032 * seeded(i + 580)];
});
const CRACKS = [0, 1, 2].map((k) => {
  const line: P3[] = [];
  let x = (seeded(k + 600) - 0.5) * 0.5, y = -0.86, z = (seeded(k + 610) - 0.5) * 0.9;
  for (let i = 0; i < 8; i++) {
    line.push([x, y, z]);
    x = clamp(x + (seeded(i * 5 + k * 31) - 0.5) * 0.5, -0.85, 0.85);
    y += 0.1 + seeded(i * 7 + k) * 0.16;
    z = clamp(z + (seeded(i * 3 + k * 17) - 0.5) * 0.34, -0.85, 0.85);
  }
  return line;
});

let faces: HTMLCanvasElement[] | null = null;
/** Three different icy faces: melted rims, frost, scratches, a window's glint. */
const faceArt = () => (faces ??= [0, 1, 2].map((v) => sheet(256, 256, (c) => {
  c.beginPath();
  c.roundRect(3, 3, 250, 250, 46);
  c.clip();
  const g = c.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, "rgba(255,255,255,.34)");
  g.addColorStop(0.45, "rgba(255,250,240,.07)");
  g.addColorStop(1, "rgba(255,244,226,.2)");
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  for (const [w, a] of [[46, 0.05], [32, 0.07], [20, 0.11], [10, 0.2], [5, 0.42]]) {
    c.lineWidth = w;
    c.strokeStyle = `rgba(255,253,246,${a})`;
    c.beginPath();
    c.roundRect(3, 3, 250, 250, 46);
    c.stroke();
  }
  c.lineWidth = 4;
  c.strokeStyle = "rgba(74,34,12,.17)";
  c.beginPath();
  c.roundRect(23, 23, 210, 210, 34);
  c.stroke();
  for (let i = 0; i < 26; i++) {
    const a = seeded(i + v * 40) * 256, b = seeded(i + v * 40 + 9) * 256, q = 8 + seeded(i + v * 7) * 28, frost = c.createRadialGradient(a, b, 0, a, b, q);
    frost.addColorStop(0, `rgba(255,255,255,${0.05 + 0.12 * seeded(i + 3)})`);
    frost.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = frost;
    c.fillRect(a - q, b - q, 2 * q, 2 * q);
  }
  c.lineCap = "round";
  for (let i = 0; i < 11; i++) {
    const a = seeded(i + v * 23) * 220 + 18, b = seeded(i + v * 31 + 5) * 220 + 18, d = seeded(i + v) * 3, l = 8 + seeded(i * 3) * 30;
    c.lineWidth = 1 + seeded(i) * 1.4;
    c.strokeStyle = `rgba(255,255,255,${0.14 + 0.26 * seeded(i + 8)})`;
    c.beginPath();
    c.moveTo(a, b);
    c.quadraticCurveTo(a + Math.cos(d) * l * 0.5 + 4, b + Math.sin(d) * l * 0.5 - 4, a + Math.cos(d) * l, b + Math.sin(d) * l);
    c.stroke();
  }
  c.fillStyle = "rgba(255,255,255,.5)";
  c.beginPath();
  c.moveTo(42, 96);
  c.quadraticCurveTo(40, 42, 98, 40);
  c.quadraticCurveTo(58, 56, 56, 98);
  c.fill();
  c.beginPath();
  c.ellipse(118, 38, 9, 3.6, 0, 0, 7);
  c.fill();
})));

/** clear: in the coffee, with cracks. smooth: no cracks. cold: no coffee bent through it either. */
export type Kind = "clear" | "smooth" | "cold";

/** One see-through ice cube of half-size `s`, turned by `a` and `b`. */
export function drawCube(c: Ctx, x: number, y: number, s: number, a: number, b: number, alpha: number, kind: Kind = "clear") {
  const at = turner(x, y, s, a, b), p = CORNERS.map(at), art = faceArt();
  const sides = FACES.map((f, i) => {
    const mean = (k: 0 | 1 | 2) => f.reduce((t, j) => t + p[j][k], 0) / 4;
    return { f, i, z: mean(2), ny: (mean(1) - y) / s, nx: (mean(0) - x) / s };
  }).sort((m, n) => m.z - n.z);
  const near = sides.slice(3);
  const path = (f: number[], k: number) => {
    const o = f.map((i) => p[i]), mx = (o[0][0] + o[2][0]) / 2, my = (o[0][1] + o[2][1]) / 2;
    c.beginPath();
    for (const q of o) c.lineTo(mix(mx, q[0], k), mix(my, q[1], k));
    c.closePath();
  };
  const skin = (q: (typeof sides)[number], o: number) => {
    o *= smooth(part(Math.abs(q.z), 0.04, 0.3));
    if (o < 0.01) return;
    const [A, B, , D] = q.f.map((k) => p[k]);
    c.save();
    c.globalAlpha = o;
    c.transform((B[0] - A[0]) / 256, (B[1] - A[1]) / 256, (D[0] - A[0]) / 256, (D[1] - A[1]) / 256, A[0], A[1]);
    c.drawImage(art[q.i % 3], 0, 0);
    c.restore();
  };
  c.save();
  c.lineJoin = c.lineCap = "round";
  // The coffee bent through it: darker low down, warm at the top.
  if (kind !== "cold") for (const q of near) {
    path(q.f, 0.84);
    const g = c.createLinearGradient(x - s * 0.6, y - s, x + s * 0.6, y + s * 1.2);
    g.addColorStop(0, `rgba(255,226,182,${0.3 * alpha})`);
    g.addColorStop(0.55, `rgba(196,132,78,${0.2 * alpha})`);
    g.addColorStop(1, `rgba(70,28,8,${0.34 * alpha})`);
    c.fillStyle = g;
    c.fill();
  }
  for (const q of sides.slice(0, 3)) skin(q, 0.38 * alpha);
  const heart = c.createRadialGradient(x, y, 0, x, y, s * 0.95);
  heart.addColorStop(0, `rgba(255,252,244,${0.5 * alpha})`);
  heart.addColorStop(0.35, `rgba(255,246,230,${0.26 * alpha})`);
  heart.addColorStop(1, "rgba(255,240,215,0)");
  c.fillStyle = heart;
  c.fillRect(x - s, y - s, 2 * s, 2 * s);
  if (kind === "clear") CRACKS.forEach((line, k) => {
    c.beginPath();
    for (const q of line.map(at)) c.lineTo(q[0], q[1]);
    c.lineWidth = s * 0.05;
    c.strokeStyle = `rgba(255,255,255,${0.1 * alpha})`;
    c.stroke();
    c.lineWidth = Math.max(0.8, s * 0.013);
    c.strokeStyle = `rgba(255,255,255,${(k ? 0.4 : 0.6) * alpha})`;
    c.stroke();
  });
  for (const q of AIR) {
    const [X, Y, Z] = at(q), R = Math.max(0.7, q[3] * s * (1 + Z * 0.25));
    c.beginPath();
    c.arc(X, Y, R, 0, 7);
    c.fillStyle = `rgba(255,250,238,${(0.22 + 0.16 * Z) * alpha})`;
    c.fill();
    c.lineWidth = Math.max(0.6, R * 0.28);
    c.strokeStyle = `rgba(255,255,255,${(0.5 + 0.25 * Z) * alpha})`;
    c.stroke();
  }
  // Faces toward the light are brighter.
  for (const q of near) {
    const lit = clamp(0.55 - q.ny * 0.45 - q.nx * 0.25);
    path(q.f, 0.84);
    c.fillStyle = `rgba(255,248,232,${0.17 * lit * alpha})`;
    c.fill();
    skin(q, (0.5 + 0.5 * lit) * alpha);
  }
  c.restore();
}
