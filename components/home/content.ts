import type { CertificationEntry, EducationEntry, PhotoCollection, PortfolioContent } from "@/types/content";
import { formatDateRange } from "../../lib/format-date-range.ts";

/**
 * What the home page says. Lists come from the published snapshot, so /admin stays in control; the lines of the story
 * itself (F1, Telogify, coffee, Candle, Toyota) have no field there and live in STORY.
 *
 * Pure, so `npm run check:home` can run it on made-up data.
 */
export const STORY = {
  f1: { title: "I really really like f1", link: { label: "See my F1 page", href: "/f1" } },
  telogify: {
    before: "I built",
    name: "Telogify",
    line: "Three insights from every F1 race weekend.",
    season: "The result says who won. Telogify answers the rest. Here’s its 2026 season.",
    // Typed in by hand from Telogify. Update them there and here together.
    figures: [
      { label: "Clean laps", value: "42,735" },
      { label: "Corner passes analyzed", value: "493,460" },
      { label: "Insights written from all of it", value: "127" },
    ],
    source: "From official timing data.",
    link: { label: "See the latest race", href: "https://www.telogify.com" },
  },
  // *Stars* mark the words set in the serif: what a line is really about.
  coffee: {
    line: ["I", "also", "really", "like", "coffee."],
    facts: [
      { label: "Busiest month of 2026", value: "October", notes: ["42 Starbucks orders", "Go-to: iced white mocha"] },
      { label: "Stars earned in four months", value: "3,097", notes: [] },
      { label: "Studying actually done over coffee", value: "0%", notes: [] },
    ],
  },
  candle: {
    before: "I also built",
    name: "Candle",
    what: "Research on a *rare* *eye* *disease,* in one place.",
    adopted: "Officially adopted by the *Choroideremia* *Research* *Foundation.*",
    press: "https://www.einpresswire.com/article/918493577/choroideremia-research-foundation-highlights-candle-a-patient-developed-resource-hub-advancing-access-to-chm-research",
    site: "https://candleforchm.org",
  },
  toyota: {
    build: { before: "At Toyota, I built", name: "a pipeline", line: "that turns written instructions into automated test scripts." },
    retry: { before: "If a script comes out wrong", name: "it tries again.", line: "It works in batches, with several AI models, and keeps up with the team’s code." },
    // What a person writes, on the car screen. Made up for this page.
    steps: ["Play some music.", "Skip this song.", "Go back home."],
  },
  skills: ["What", "I build with"],
  index: { projects: "What else I’ve built.", experience: "Where I’ve been.", education: "Where I’ve studied.", certifications: "What I’ve learned." },
  photos: { title: "And, I take pictures.", all: "All photos" },
  contact: "Stay in touch.",
} as const;

/**
 * Stored text -> what this page says instead, in plain words. Keyed on the exact text in the database, so editing an entry
 * in /admin always wins: the new text no longer matches and shows as written. [line, smaller line].
 */
const PLAIN: Record<string, readonly [string, string?]> = {
  "Personal Portfolio": ["This website"],
  "Semi-finalist at AlgoFest 2026 (200+ submissions); deployed a fine-tuned RoBERTa NER pipeline that redacts PII before any text reaches an LLM.": [
    "Removes personal details from text before it reaches an AI model.",
    "AlgoFest 2026 semifinalist.",
  ],
  "Async Python daemon scoring all F1 drivers to rotate onboard camera feeds.": ["Switches onboard cameras automatically to catch the best action."],
  "Deployed a 4-agent LangGraph pipeline for deduplicating vendor records using fuzzy matching and GPT-4.": [
    "Uses four AI agents to find duplicate companies in vendor records.",
  ],
  "Built a personal website, leaning into minimalism.": ["Next.js and React.", "The car, the ice and the coffee are all drawn in code."],
  "B.S. Computer Science (Machine Intelligence & Security)": ["B.S. Computer Science, Machine Intelligence & Security"],
  "Minor, Statistics": ["Minor in Statistics"],
  "PER, EVC, Google Developer Group, Claude Builder Club, F1@P": ["Google Developer Group, Claude Builder Club, F1@P"],
  "Plano West Senior High School": ["Plano West Senior High"],
  "Distinguished Level of Achievement, Summa Cum Laude": ["Summa Cum Laude, Distinguished Level of Achievement"],
  "Clarinet player & Logistics Captain, AI Club Officer, NHS": ["Clarinet player and Logistics Captain, AI Club Officer, NHS"],
  "Generative AI & Large Language Models": ["Generative AI & LLMs"],
  "AWS & DeepLearning.AI": ["AWS and DeepLearning.AI"],
};
const plain = (stored: string) => curly(PLAIN[stored]?.[0] ?? stored);
const curly = (s: string) => s.replace(/(\w)'(\w)/g, "$1’$2");

/**
 * The order this page was designed with, next to the stored order it was chosen against. It applies only while the stored
 * order is still that one: reorder the list in /admin and the page follows. New entries keep the place they were given.
 */
const ORDER = {
  projects: {
    stored: ["project-01", "project-02", "project-portfolio", "project-securify"],
    shown: ["project-securify", "project-01", "project-02", "project-portfolio"],
  },
  certifications: {
    stored: ["cert-google-cyber", "cert-anthropic-academy", "cert-umich-c", "cert-aws-dlai", "cert-certiport-java"],
    shown: ["cert-google-cyber", "cert-anthropic-academy", "cert-aws-dlai", "cert-umich-c", "cert-certiport-java"],
  },
};
export function inOrder<T extends { id: string }>(list: T[], { stored, shown }: { stored: string[]; shown: string[] }): T[] {
  const known = list.filter((e) => stored.includes(e.id));
  if (known.map((e) => e.id).join() !== stored.filter((id) => known.some((e) => e.id === id)).join()) return list;
  const next = shown.flatMap((id) => known.filter((e) => e.id === id));
  return list.map((e) => (stored.includes(e.id) ? next.shift()! : e));
}

/** One line of the index: a name, then what it was. */
export interface Row {
  id: string;
  name: string;
  date?: string;
  line?: string;
  small?: string;
  href?: string;
}
export type KeyIcon = "claude" | "codex" | "book";
export interface SkillGroup {
  /** Fills the blank in "What ___ I build with". */
  name: string;
  keys: { label: string; icon?: KeyIcon }[];
}
export interface HomeContent {
  hero: { line: string; small: string };
  candle: { press: string; site: string };
  projects: Row[];
  experience: Row[];
  education: Row[];
  certifications: Row[];
  skills: SkillGroup[];
}

/** These two have scenes of their own. */
const OWN_SCENE = ["project-candle", "project-telogify"];

const sameDates = (a: EducationEntry, b: EducationEntry) => a.institution === b.institution && a.startDate === b.startDate && a.endDate === b.endDate;

function schools(entries: EducationEntry[]): Row[] {
  const groups: EducationEntry[][] = [];
  for (const e of entries) {
    const last = groups.at(-1);
    // A minor is stored as its own entry with the same school and dates. It is one school here.
    if (last && sameDates(last[0], e)) last.push(e);
    else groups.push([e]);
  }
  return groups.map((g) => ({
    id: g[0].id,
    name: plain(g[0].institution),
    date: formatDateRange(g[0]),
    line: g.map((e) => plain(e.credential)).join(". "),
    small: plain(g.flatMap((e) => e.activities ?? []).join(", ")) || undefined,
  }));
}

/** A program links to one of its certificates: the one named here, or else its latest. */
const PROGRAM_COURSE = ["course-anthropic-code-action"];
function certificate(c: CertificationEntry): Row {
  const course = c.courses?.find((x) => PROGRAM_COURSE.includes(x.id)) ?? c.courses?.at(-1);
  const line = c.id === "cert-anthropic-academy" && c.issuer === "Anthropic" ? "Claude Code, MCP, subagents" : plain(c.issuer);
  return { id: c.id, name: plain(c.title), line: line || undefined, href: c.credentialUrl || course?.credentialUrl };
}

/** The stored names of the skill groups are headings. These read well in the middle of a sentence. */
const GROUP_NAME: Record<string, string> = {
  "Programming Languages": "languages",
  "AI & Machine Learning": "AI",
  "Backend & Data": "backend and data",
  Frontend: "frontend",
  "Developer Tools": "tools",
};
/**
 * The keyboard shows a selection. `keys` maps what a key says to the stored skill it stands for; `off` are stored skills
 * left out on purpose. A skill added in /admin is in neither, so it gets a key of its own; one removed there loses its key.
 */
const KEYBOARD: Record<string, { keys: readonly (readonly [label: string, stored: string | null, icon?: KeyIcon])[]; off: readonly string[] }> = {
  "skills-programming": {
    keys: [["Python", "Python"], ["TypeScript", "TypeScript"], ["Java", "Java"], ["C", "C"], ["SQL", "SQL"]],
    off: ["JavaScript"],
  },
  "skills-ml": {
    keys: [["PyTorch", "PyTorch"], ["Transformers", "Hugging Face Transformers"], ["LangGraph", "LangGraph"], ["spaCy", "spaCy"]],
    // pgvector is stored here and shown with the databases.
    off: ["scikit-learn", "sentence-transformers", "LangChain", "OpenAI API", "OpenCV", "pgvector"],
  },
  "skills-backend-data": {
    keys: [["PostgreSQL", "PostgreSQL"], ["FastAPI", "FastAPI"], ["pgvector", "pgvector"], ["Pandas", "Pandas"]],
    off: ["SQLAlchemy", "Pydantic", "MySQL", "SQLite", "Polars", "NumPy", "Matplotlib"],
  },
  "skills-frontend": {
    keys: [["React", "React"], ["Next.js", "Next.js"], ["Tailwind CSS", "Tailwind CSS"]],
    off: ["Framer Motion", "Vite"],
  },
  "skills-devtools": {
    // The last three are not in the published skills yet. Add them in /admin and they are matched by name.
    keys: [["Git", "Git/GitHub"], ["Docker", "Docker"], ["pytest", "pytest"], ["Claude Code", null, "claude"], ["Codex", null, "codex"], ["Context7", null, "book"]],
    off: ["docker-compose", "REST APIs", "ruff", "uv", "Streamlit", "Vercel", "Railway", "STM32"],
  },
};
function keyboard(groups: PortfolioContent["skills"]): SkillGroup[] {
  const leftOut = new Set(groups.flatMap((g) => KEYBOARD[g.id]?.off.filter((x) => g.items.includes(x)) ?? []));
  // What a group's own list above already accounts for. A skill that moved to another group is new there.
  const placed = new Set(groups.flatMap((g) => {
    const mine = KEYBOARD[g.id];
    if (!mine) return [];
    return [...[...mine.off, ...mine.keys.map(([, from]) => from)].filter((x) => x !== null && g.items.includes(x)), ...mine.keys.flatMap(([label, from]) => (from === null ? [label] : []))];
  }));
  return groups
    .map((g) => {
      const mine = KEYBOARD[g.id];
      const chosen = (mine?.keys ?? []).filter(([, from]) => from === null || g.items.includes(from) || leftOut.has(from)).map(([label, , icon]) => ({ label, icon }));
      const added = g.items.filter((s) => !placed.has(s)).map((label) => ({ label }));
      return { name: GROUP_NAME[g.category] ?? g.category, keys: [...chosen, ...added] };
    })
    .filter((g) => g.keys.length > 0);
}

export function homeContent(p: PortfolioContent): HomeContent {
  const [line = "", ...rest] = p.heroSubtitle.split(/\n+/).map((s) => s.trim());
  const candle = p.projects.find((x) => x.id === "project-candle")?.links ?? [];
  return {
    hero: { line, small: rest.join(" ") },
    candle: {
      press: candle.find((l) => l.icon === "newspaper")?.url ?? STORY.candle.press,
      site: candle.find((l) => l.icon !== "newspaper")?.url ?? STORY.candle.site,
    },
    projects: inOrder(p.projects.filter((x) => !OWN_SCENE.includes(x.id)), ORDER.projects).map((x) => ({
      id: x.id,
      name: plain(x.title),
      line: plain(x.description) || undefined,
      small: PLAIN[x.description]?.[1],
      href: x.githubUrl || x.links?.[0]?.url,
    })),
    experience: p.experience.map((e) => ({ id: e.id, name: plain(e.org), date: formatDateRange(e), line: plain(e.role) || undefined, small: e.tags.join(", ") || undefined })),
    education: schools(p.education),
    certifications: inOrder(p.certifications, ORDER.certifications).map(certificate),
    skills: keyboard(p.skills),
  };
}

export interface WallPhoto {
  src: string;
  alt: string;
  album: string;
  width: number;
  height: number;
  /** The first photo of its album on the wall. The keyboard stops once per album, not at every photo. */
  first: boolean;
}

/** Not Tanish's own photos. */
const NOT_ON_THE_WALL = ["super-max"];
const WALL_SIZE = 45;

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/**
 * A shuffle that is the same on every build. Each album is spread evenly over the wall, so its photos never clump, and
 * bigger albums simply come up more often.
 */
export function wallPhotos(collections: PhotoCollection[]): WallPhoto[] {
  const all = collections
    .filter((c) => !NOT_ON_THE_WALL.includes(c.slug))
    .flatMap((c) =>
      c.photos
        .filter((p) => p.width && p.height)
        .sort((a, b) => hash(a.src) - hash(b.src))
        .map((p, i, list) => ({ src: p.src, alt: p.alt, album: c.slug, width: p.width!, height: p.height!, at: (i + (hash(c.slug) % 997) / 997) / list.length })),
    )
    .sort((a, b) => a.at - b.at)
    .slice(0, WALL_SIZE);
  const seen = new Set<string>();
  return all.map(({ at: _at, ...p }) => {
    const first = !seen.has(p.album);
    seen.add(p.album);
    return { ...p, first };
  });
}
