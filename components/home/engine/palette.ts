import type { RGB } from "./math";

/**
 * Everything that is drawn takes its color from one of two complete palettes: light mode is day, dark mode is night, from
 * the name to the footer. Text colors live in home.module.css; `npm run check:home` keeps the shared ones equal.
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
  /** Text in the menu bar over plain color. */
  nav: string;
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
  screen: { bg: string; edge: string; text: string; button: string; icon: string; on: string; onIcon: string; tick: string };
  sheets: { projects: string; experience: string; education: string; certifications: string };
  land: { sky: string; sun: string; hills: string[] };
}

export const DAY: Palette = {
  day: true,
  paper: "#f1efe9",
  ink: "#000000",
  red: "#d9120e",
  floor: [[0.8, 0.065, 0.05], [0.44, 0.02, 0.03], [0.24, 0.012, 0.018]],
  glow: "#cc110d",
  skills: "#c5d4bd",
  tray: "#c9c6bd",
  cap: "#ffffff",
  label: "#16161a",
  nav: "#16161a",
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
  screen: { bg: "#f6f8fa", edge: "#8d9aa8", text: "#16202c", button: "#dbe3ea", icon: "#4b5c6c", on: "#16202c", onIcon: "#ffffff", tick: "#6d8092" },
  sheets: { projects: "#f2c3ae", experience: "#a8c5dc", education: "#e3c583", certifications: "#cfc0e4" },
  land: { sky: "243,205,160", sun: "#fff8e6", hills: ["#dcae8a", "#94756f", "#1d2c29"] },
};

export const NIGHT: Palette = {
  day: false,
  paper: "#0d0d0f",
  ink: "#efece4",
  red: "#260607",
  floor: [[0.42, 0.032, 0.032], [0.1, 0.008, 0.012], [0.74, 0.06, 0.045]],
  glow: "#6b0808",
  skills: "#12211a",
  tray: "#17171a",
  cap: "#2f2f35",
  label: "#f4f1ea",
  nav: "#efece4",
  ice: ["#7f929c", "#5c6e78", "#42525b"],
  iceRear: ["#53646d", "#3f4f58", "#303d45"],
  iceWet: ["#7a4c2a", "#5d371c", "#432512"],
  iceWetRear: ["#5a351b", "#452712", "#321b0c"],
  brew: [[0.27, 0.15, 0.08], [0.41, 0.245, 0.14], [0.245, 0.11, 0.058], [0.11, 0.048, 0.022], [0.0196, 0.0078, 0.0039]],
  foam: [[0.42, 0.25, 0.14], [0.3, 0.165, 0.085]],
  coffeeEdge: "84,48,24",
  milk: 0.42,
  room: "#050201",
  halo: "",
  wax: ["#24150d", "#1b0f09", "#100806", "#050201"],
  wick: "#5a3a26",
  road: "#060a16",
  lane: "255,236,206",
  headlights: true,
  screen: { bg: "#141b33", edge: "#39415c", text: "#ffffff", button: "#2a3454", icon: "#9fb0d4", on: "#ffffff", onIcon: "#0b1020", tick: "#5b6b92" },
  sheets: { projects: "#2b1613", experience: "#0f2034", education: "#2e220c", certifications: "#21183a" },
  land: { sky: "62,84,130", sun: "#f1ecdc", hills: ["#22314f", "#141d34", "#070b15"] },
};
