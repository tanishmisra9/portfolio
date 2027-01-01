import type { RGB } from "./math";

/**
 * Everything that is drawn takes its color from one of two complete palettes: light mode is day, dark mode is night, from
 * the name to the footer. Text colors live in home.css; `npm run check:home` keeps the shared ones equal.
 * `floor`, `brew` and `foam` go straight into shaders, so they are 0 to 1.
 */
export interface Palette {
  day: boolean;
  paper: string;
  ink: string;
  red: string;
  floor: [RGB, RGB, RGB];
  glow: string;
  /** Behind the keyboard, and the keyboard itself. */
  skills: string;
  tray: string;
  cap: string;
  label: string;
  ice: string[];
  iceRear: string[];
  iceWet: string[];
  iceWetRear: string[];
  brew: [RGB, RGB, RGB, RGB, RGB];
  foam: [RGB, RGB];
  coffeeEdge: string;
  milk: number;
  room: string;
  halo: string;
  wax: string[];
  wick: string;
  road: string;
  lane: string;
  headlights: boolean;
  /** The dashboard: its lit edge, its top, its foot, and the strip of light along it. */
  dash: [string, string, string, string];
  /** The test that passed, and the page it opens into. */
  pass: string;
  screen: { bg: string; edge: string; text: string; button: string; icon: string; on: string; onIcon: string; tick: string };
  projects: string;
  /** "How I got here", one color per period. */
  sky: readonly [string, string, string];
  land: { sky: string; sun: string; hills: string[] };
}

export const DAY: Palette = {
  day: true,
  paper: "#fafaf9",
  ink: "#1c1c1a",
  red: "#d9120e",
  floor: [[0.8, 0.065, 0.05], [0.44, 0.02, 0.03], [0.24, 0.012, 0.018]],
  glow: "#cc110d",
  skills: "#c5d4bd",
  tray: "#c9c6bd",
  cap: "#ffffff",
  label: "#16161a",
  ice: ["#e9f0f2", "#c9d6db", "#a5b7bf"],
  iceRear: ["#c3d1d7", "#a9bac2", "#8ea2ab"],
  iceWet: ["#e9c897", "#d2a368", "#b98548"],
  iceWetRear: ["#d3a970", "#bd8a51", "#a3713a"],
  brew: [[0.875, 0.715, 0.51], [0.705, 0.49, 0.31], [0.825, 0.615, 0.375], [0.915, 0.765, 0.55], [0.925, 0.788, 0.584]],
  foam: [[0.9, 0.765, 0.585], [0.8, 0.62, 0.41]],
  coffeeEdge: "206,162,108",
  milk: 1,
  room: "#ecc995",
  halo: "255,247,222",
  wax: ["#c99a62", "#c08f58", "#b07f4b", "#9a6a3a"],
  wick: "#6b4526",
  road: "#dde5ec",
  lane: "92,112,130",
  headlights: false,
  dash: ["#f4f7f9", "#aab6c0", "#8797a5", "#eef4f8"],
  pass: "#17754a",
  screen: { bg: "#f6f8fa", edge: "#8d9aa8", text: "#16202c", button: "#dbe3ea", icon: "#4b5c6c", on: "#16202c", onIcon: "#ffffff", tick: "#6d8092" },
  projects: "#f2c3ae",
  sky: ["#a8c5dc", "#e0cfa3", "#bcc8cc"],
  land: { sky: "243,205,160", sun: "#fff8e6", hills: ["#dcae8a", "#94756f", "#1d2c29"] },
};

export const NIGHT: Palette = {
  day: false,
  paper: "#000000",
  ink: "#e5e5e5",
  red: "#860c0b",
  floor: [[0.42, 0.032, 0.032], [0.1, 0.008, 0.012], [0.74, 0.06, 0.045]],
  glow: "#6b0808",
  skills: "#12211a",
  tray: "#17171a",
  cap: "#2f2f35",
  label: "#f4f1ea",
  ice: ["#7f929c", "#5c6e78", "#42525b"],
  iceRear: ["#53646d", "#3f4f58", "#303d45"],
  iceWet: ["#7a4c2a", "#5d371c", "#432512"],
  iceWetRear: ["#5a351b", "#452712", "#321b0c"],
  brew: [[0.42, 0.245, 0.135], [0.56, 0.35, 0.205], [0.38, 0.19, 0.102], [0.215, 0.102, 0.05], [0.07, 0.032, 0.017]],
  foam: [[0.55, 0.355, 0.21], [0.42, 0.25, 0.135]],
  coffeeEdge: "128,78,42",
  milk: 0.56,
  room: "#050201",
  halo: "",
  wax: ["#24150d", "#1b0f09", "#100806", "#050201"],
  wick: "#5a3a26",
  road: "#060a16",
  lane: "255,236,206",
  headlights: true,
  dash: ["#4a5678", "#151b30", "#03050b", "#ffb46a"],
  pass: "#11623c",
  screen: { bg: "#141b33", edge: "#39415c", text: "#ffffff", button: "#2a3454", icon: "#9fb0d4", on: "#ffffff", onIcon: "#0b1020", tick: "#5b6b92" },
  projects: "#2b1613",
  sky: ["#0f2034", "#2a2213", "#152528"],
  land: { sky: "62,84,130", sun: "#f1ecdc", hills: ["#22314f", "#141d34", "#070b15"] },
};
