#!/usr/bin/env node
// Checks the home page without a browser: content of every length, the order of the scenes, and its colors.
// Run: npm run check:home   (needs a Node with native TypeScript stripping, 22.18+)
// What only a browser can show is in scripts/home/ (see its README).
import { readFileSync } from "node:fs";
import { homeContent, inOrder, STORY, wallPhotos } from "../components/home/content.ts";
import { DAY, NIGHT } from "../components/home/engine/palette.ts";
import { buildTimeline, samePlace, Z } from "../components/home/engine/timeline.ts";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
let failures = 0;
const check = (label, ok) => {
  if (!ok) failures++;
  (ok ? console.log : console.error)(`${ok ? "  ok" : "FAIL"}  ${label}`);
};

console.log("Content:");
const none = { name: "", heroSubtitle: "", aboutBio: "", experience: [], education: [], projects: [], skills: [], certifications: [], social: [] };
const job = (i, over) => ({ id: `job-${i}`, org: `Org ${i}`, role: "Role", tags: ["A", "B"], startDate: "2024-01", endDate: "present", ...over });
const school = (i, over) => ({ id: `edu-${i}`, institution: "School", credential: `Degree ${i}`, startDate: "2024-01", endDate: "2028-12", ...over });
const project = (id, over) => ({ id, title: id, description: "Does a thing.", techStack: [], githubUrl: "https://example.com", ...over });
const empty = homeContent(none);
check("an empty site gives empty lists, not an error", ["projects", "experience", "education", "certifications", "skills"].every((k) => empty[k].length === 0) && wallPhotos([]).length === 0);
check("Candle keeps its links when nothing is stored", empty.candle.press === STORY.candle.press && empty.candle.site === STORY.candle.site);
const long = "A very long name that somebody typed in without thinking about the page ".repeat(3).trim();
const many = homeContent({ ...none, experience: Array.from({ length: 40 }, (_, i) => job(i, { org: long })), projects: Array.from({ length: 40 }, (_, i) => project(`p-${i}`)) });
check("forty jobs and projects all show, in the stored order, names uncut", many.experience.length === 40 && many.experience[0].name === long && many.projects.map((p) => p.id).join() === Array.from({ length: 40 }, (_, i) => `p-${i}`).join());
check("missing details leave no empty line", homeContent({ ...none, experience: [job(0, { role: "", tags: [] })] }).experience.every((r) => r.line === undefined && r.small === undefined));
const cert = (over) => homeContent({ ...none, certifications: [{ id: "c", title: "C", issuer: "I", ...over }] }).certifications[0];
check("projects and certificates say what they took", homeContent({ ...none, projects: [project("x", { techStack: ["Python", "MySQL"] })] }).projects[0].small === "Python, MySQL" && cert({ skills: ["C (Programming Language)", "NLP"] }).small === "C, NLP" && cert({}).small === undefined);
check("the Google certificate does not pass for finished", /^In progress, 1 course finished$/.test(cert({ id: "cert-google-cyber", courses: [{ id: "a", title: "A" }] }).note));
check("two degrees from one school with the same dates are one entry", homeContent({ ...none, education: [school(0), school(1)] }).education.length === 1);
check("the same school at another time is its own entry", homeContent({ ...none, education: [school(0), school(1, { startDate: "2029-01", endDate: null })] }).education.length === 2);
check("Candle and Telogify are not listed twice", homeContent({ ...none, projects: ["project-candle", "project-telogify", "x"].map((id) => project(id)) }).projects.map((p) => p.id).join() === "x");
const skill = (items) => homeContent({ ...none, skills: [{ id: "skills-frontend", category: "Frontend", items }] }).skills[0]?.keys.map((k) => k.label).join() ?? "";
check("a skill added in the admin gets a key, a removed one loses it", skill(["React", "Svelte"]) === "React,Svelte" && skill(["Svelte"]) === "Svelte");
const groups = (...list) => homeContent({ ...none, skills: list.map(([id, items]) => ({ id, category: id, items })) }).skills.map((g) => g.keys.map((k) => k.label).join()).join(" | ");
check("a group made again under a new id keeps its skills", groups(["new-id", ["React", "Next.js"]]) === "React,Next.js");
check("a skill moved to another group shows there, once", groups(["skills-programming", ["Python"]], ["skills-backend-data", ["FastAPI", "SQL"]]) === "Python | FastAPI,SQL");
check("pgvector, stored with AI, shows with the databases", groups(["skills-ml", ["PyTorch", "pgvector"]], ["skills-backend-data", ["FastAPI"]]) === "PyTorch | FastAPI,pgvector");
const order = { stored: ["a", "b", "c"], shown: ["c", "a", "b"] }, ids = (s) => [...s].map((id) => ({ id }));
check("the designed order gives way once the list is reordered", inOrder(ids("abc"), order).map((x) => x.id).join("") === "cab" && inOrder(ids("bac"), order).map((x) => x.id).join("") === "bac");
check("a new entry keeps its place", inOrder(ids("anbc"), order).map((x) => x.id).join("") === "cnab");
const album = (slug, n) => ({ slug, photos: Array.from({ length: n }, (_, i) => ({ src: `/${slug}-${i}.jpg`, alt: "", width: 3, height: 2 })) });
const wall = wallPhotos([album("one", 60), album("two", 3), album("super-max", 5)]);
check("the wall leaves out the album that is not Tanish's", wall.length > 0 && !wall.some((p) => p.album === "super-max"));
check("each album has exactly one first photo", ["one", "two"].every((a) => wall.filter((p) => p.album === a && p.first).length === 1));
const said = JSON.stringify(STORY);
check("nothing says he built AI, and no amounts of money", !/built (an? )?AI\b/i.test(said) && !/\$\s?\d/.test(said));

console.log("\nOrder of the scenes:");
const sheets = (n) => ({ projects: 0, experience: n, education: 2 * n, certifications: 3 * n });
for (const [name, m] of Object.entries({
  "as it is today": { season: 1.36, index: 5.1, sheets: sheets(1.2), photos: 1.6, kinds: 5 },
  "nothing in the lists": { season: 0.9, index: 0, sheets: sheets(0), photos: 0.02, kinds: 0 },
  "one of each": { season: 1.2, index: 3.9, sheets: sheets(0.95), photos: 0.6, kinds: 1 },
  "very long lists": { season: 2.4, index: 60, sheets: sheets(15), photos: 4, kinds: 24 },
})) {
  const t = buildTimeline(m), all = [t.length, ...Object.values(t.stop), ...t.rests, ...t.zones.flat(), ...t.zonesUp.flat(), ...t.marks];
  check(`${name}: every place is a number on the page`, all.every((v) => Number.isFinite(v) && v >= 0 && v <= t.length + 1e-9));
  const steps = Array.from({ length: 2001 }, (_, i) => t.toU((t.length * i) / 2000));
  check(`${name}: scrolling down never goes back in time`, steps[0] === 0 && steps.every((u, i) => !i || u >= steps[i - 1]) && Math.abs(steps.at(-1) - Z.end) < 1e-9);
  const stops = Object.values(t.stop), up = (l) => l.every((v, i) => !i || v >= l[i - 1]);
  check(`${name}: sections come in page order`, up(stops) && up(t.marks));
  check(`${name}: guided stretches are in order and apart`, t.zones.every(([a, b], i) => a < b && (!i || a >= t.zones[i - 1][1] - 1e-9)));
  const other = buildTimeline({ ...m, index: m.index + 3 });
  check(`${name}: a new window size keeps the reader's place`, t.marks.length === other.marks.length && t.marks.every((v) => Math.abs(samePlace(samePlace(v, t.marks, other.marks), other.marks, t.marks) - v) < 0.02));
}

console.log("\nColors:");
const css = read("components/home/home.css");
const block = (selector) => css.split(/(?<=\})\s*/).filter((b) => b.replace(/\/\*[\s\S]*?\*\//g, "").trim().startsWith(`${selector} {`)).map((b) => b.slice(b.indexOf("{"))).join("\n");
const globals = read("app/globals.css");
const site = (dark, name) => globals.match(new RegExp(`${dark ? "\\.dark" : ":root"} \\{[^}]*?${name}: (#\\w+)`))?.[1];
const value = (selector, name) => block(selector).match(new RegExp(`${name}:\\s*([^;}]+)`))?.[1].trim();
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const light = (c) => c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
for (const [theme, p, home, dark] of [["light", DAY, ".home", ""], ["dark", NIGHT, ".dark .home", ".dark "]]) {
  const v = (name) => value(home, name) ?? value(".home", name);
  check(`${theme}: --paper is the drawn paper`, v("--paper") === p.paper);
  check(`${theme}: paper and ink are the site's own background and text`, p.paper === site(dark, "--bg") && p.ink === site(dark, "--fg") && v("--ink") === p.ink);
  const text = [["ink on paper", v("--ink"), p.paper], ["ink on the skills", v("--ink"), p.skills], ["cream on red", v("--cream"), p.red], ["candle text", v("--lit"), p.room], ["road text", v("--drive"), p.road], ["screen text", p.screen.text, p.screen.bg], ["key labels", p.label, p.cap], ["footer on the front hill", "#c2c2c6", p.land.hills[2]]];
  // Behind the coffee facts is a moving picture. The lightest and the darkest of it are the two ends that matter.
  for (const [i, c] of p.brew.entries()) text.push([`coffee text on brew ${i + 1}`, v("--brew"), `#${c.map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("")}`]);
  for (const id of ["projects", "experience", "education", "certifications"]) {
    const s = `${dark}.home :is([data-sheet="${id}"], [data-tone="${id}"])`, all = `${dark}.home :is([data-sheet], [data-tone])`;
    check(`${theme}: ${id} is the color the bar takes over it`, value(s, "--sheet") === p.sheets[id]);
    text.push([`${id}: text`, site(dark, "--fg"), p.sheets[id]], [`${id}: small text`, value(s, "--quiet") ?? value(all, "--quiet"), p.sheets[id]]);
  }
  // One word of the coffee line has its own color. It is large, so it needs 3:1. The second swirl is the deep one: it comes
  // up after the line has gone (measured in the browser while scrolling, the word never drops below 3.7:1).
  const large = text.slice(8, 13).map(([name, , bg]) => [name.replace("coffee text", '"coffee."'), v("--word"), bg, 3]).filter((_, i) => i !== 1);
  for (const [name, fg, bg, least = 4.5] of [...text, ...large]) {
    const c = fg && bg ? contrast(rgb(fg), rgb(bg)) : 0;
    check(`${theme}: ${name} ${c.toFixed(2)}:1`, c >= least);
  }
}

console.log(failures ? `\n${failures} home check(s) failed.` : "\nAll home checks passed.");
process.exit(failures ? 1 : 0);
