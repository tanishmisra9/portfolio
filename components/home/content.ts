import type { PhotoCollection, PortfolioContent } from "@/types/content";

/**
 * What the home page says. Lists come from the published snapshot, so /admin stays in control; the lines of the story
 * itself (F1, Telogify, coffee, Candle, Toyota, "How I got here") have no field there and live in STORY.
 *
 * Pure, so `npm run check:home` can run it on made-up data.
 */
export const STORY = {
  f1: { title: "I really really like f1", link: { label: "See my F1 page", tip: "My Formula 1 page", href: "/f1" } },
  telogify: {
    before: "I built",
    name: "Telogify",
    line: "Three insights from every F1 race weekend.",
    why: "Some of the best stories in a race weekend are sitting in the *data.* I built Telogify to go get them.",
    // How it works, a figure a step. Typed in by hand from Telogify: update them there and here together.
    steps: [
      { value: "42,735", line: "clean laps of the 2026 season, each one full of data." },
      { value: "493,460", line: "passes through a corner, measured and compared by code." },
      { value: "127", line: "insights, written by AI. None goes out until every number checks out." },
    ],
    heard: "What people around F1 said",
    // Word for word from telogify.com/how-it-works.
    quotes: [
      { text: "Neat job on Telogify, the extra layer of analytics is an interesting touch, worth developing.", who: "Race strategy team member, Formula 1 team" },
      { text: "We took a look at the platform and it’s impressive work, especially for a solo developer.", who: "F1 timing and data project" },
      { text: "Hey, this is really great.", who: "Video producer, F1 YouTube channel" },
      { text: "Love the design.", who: "F1 data project maintainers" },
    ],
    link: { label: "Visit Telogify", tip: "Open Telogify in a new tab", href: "https://www.telogify.com" },
    post: { slug: "Telogify-build", label: "Read how I built it" },
  },
  // A `post` is linked while a post with that slug is published.
  // *Stars* mark the words in bold: what a line is really about.
  coffee: {
    line: ["I", "also", "really", "like", "coffee."],
    facts: [
      { value: "42", label: "Starbucks orders in October alone.", note: "Usually an iced white mocha with hazelnut." },
      { value: "0%", label: "of my studying actually done over coffee." },
    ],
  },
  candle: {
    before: "I also built",
    name: "Candle",
    what: "Every clinical trial and research paper on *choroideremia,* a rare inherited eye disease, in plain language.",
    adopted: "Now officially adopted by the *Choroideremia* *Research* *Foundation.*",
    press: "https://www.einpresswire.com/article/918493577/choroideremia-research-foundation-highlights-candle-a-patient-developed-resource-hub-advancing-access-to-chm-research",
    site: "https://candleforchm.org",
    post: { slug: "candle-v2", label: "Read how I rebuilt it" },
  },
  toyota: {
    build: { before: "At Toyota, I built", name: "a pipeline", line: "that turns written instructions into automated test scripts." },
    retry: { before: "If a script comes out wrong", name: "it tries again.", lines: [
        "The exact error goes back to where it started, so each retry fixes *only* *what* *went* *wrong.*",
      ] },
    // Both figures are in the published post.
    payoff: { was: "What took 3 hours now takes", now: "25 seconds.", line: "to turn a written test case into an automation script." },
    post: { slug: "toyota-reflection", label: "Read about my summer there" },
    // What a person writes, on the car screen. Made up for this page.
    steps: ["Play some music.", "Skip this song.", "Go back home."],
  },
  skills: "What I build with.",
  projects: { title: "What else I’ve built." },
  // Jobs, schools and certificates, told as one story. Written here, not read from /admin, until the admin has fields for it.
  journey: {
    title: "How I got here.",
    // In the order they happened. Add a step to the last group, or a new group for a new period: the colors take turns. A date is when it began.
    // *Stars* mark what changed.
    eras: [
      [
        { date: "jun 2023", head: "I got my *first* *part-time* *job.*", line: "I welcomed students, helped customers and did office work at a college prep center.", meta: "Student Worker, Karen Dillard’s College Prep" },
        { date: "mar 2024", head: "I interned in *AI* *before* *college.*", line: "I trained a model to help flag sensitive data, and retraining it on its own mistakes helped lift accuracy from 22% to 90%.", meta: "Data, Analytics, and AI Intern, Q Spark Group" },
      ],
      [
        { date: "may 2025", head: "I graduated from *Plano* *West.*", line: "I played clarinet in the marching band and helped lead the AI Club.", meta: "Plano West Senior High School" },
        { date: "aug 2025", head: "I became a *Boilermaker.*", line: "I’m studying computer science with concentrations in machine intelligence and security, plus a statistics minor.", meta: "Purdue University" },
      ],
      [
        { date: "may 2026", head: "I spent the summer at *Toyota.*", line: "Back in Plano, I built an AI pipeline that turns written tests for car infotainment screens into automation scripts.", meta: "Software Engineering Co-op, Toyota Motor North America" },
        { date: "now", head: "I’m working with *The* *Data* *Mine.*", line: "My team is working with Cummins to help technicians capture clearer images of engine parts.", meta: "Corporate Partners, Purdue University" },
      ],
    ],
    aside: {
      title: "*Certifications* along the way.",
      // One line each, in this order. `courses` is how many are finished, `href` a page that proves it. The issuer only when the title does not say it.
      credentials: [
        { title: "Google AI Professional Certificate", done: true },
        { title: "Anthropic Academy", done: true, courses: 7 },
        { title: "Google Cybersecurity Certificate", done: false, courses: 3 },
      ] as Credential[],
      link: "Full credentials on LinkedIn",
    },
  },
  photos: { title: "I take pictures, too.", all: "All photos" },
} as const;

/**
 * Stored text -> what this page says instead, in plain words. Keyed on the exact text in the database, so editing an entry
 * in /admin always wins: the new text no longer matches and shows as written. [line, note under the name].
 */
const PLAIN: Record<string, readonly [string, string?]> = {
  "Personal Portfolio": ["This website"],
  "Semi-finalist at AlgoFest 2026 (200+ submissions); deployed a fine-tuned RoBERTa NER pipeline that redacts PII before any text reaches an LLM.": [
    "Removes personal details from text before it reaches an AI model.",
    "AlgoFest 2026 semifinalist",
  ],
  "Async Python daemon scoring all F1 drivers to rotate onboard camera feeds.": ["Switches onboard cameras automatically to catch the best action."],
  "Deployed a 4-agent LangGraph pipeline for deduplicating vendor records using fuzzy matching and GPT-4.": [
    "Uses four AI agents to find duplicate companies in vendor records.",
  ],
  "Built a personal website, leaning into minimalism.": ["The car, the ice and the coffee are all drawn in code."],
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
/**
 * A stack as a sentence, so it reads as what the thing is made with. Without the explanations: "C (Programming Language)" is
 * "C".
 */
const sentence = new Intl.ListFormat("en-US");
const listed = (tags: string[] = []) => (tags.length ? `Built with ${sentence.format(tags.map((t) => t.replace(/ \(.*\)$/, "")))}` : undefined);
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
};
export function inOrder<T extends { id: string }>(list: T[], { stored, shown }: { stored: string[]; shown: string[] }): T[] {
  const known = list.filter((e) => stored.includes(e.id));
  if (known.map((e) => e.id).join() !== stored.filter((id) => known.some((e) => e.id === id)).join()) return list;
  const next = shown.flatMap((id) => known.filter((e) => e.id === id));
  return list.map((e) => (stored.includes(e.id) ? next.shift()! : e));
}

/** Something learned outside school. */
export interface Credential {
  title: string;
  issuer?: string;
  done: boolean;
  courses?: number;
  href?: string;
}
export function credentialNote({ issuer, done, courses }: Credential): string {
  const count = courses ? `${courses} ${courses === 1 ? "course" : "courses"}` : undefined;
  return [issuer, ...(done ? [count ? `${count} completed` : "Completed"] : ["In progress", count])].filter(Boolean).join(", ");
}

/** One line of the index: on the left a name and a note on it, on the right what it was and what it took. */
export interface Row {
  id: string;
  name: string;
  /** When, or how it went. */
  note?: string;
  line?: string;
  /** The stack or the skills. */
  small?: string;
  href?: string;
}
export interface SkillGroup {
  /** Stands under the heading while its keys are lit. */
  name: string;
  keys: { label: string }[];
}
export interface HomeContent {
  hero: { line: string; small: string };
  candle: { press: string; site: string; stack?: string };
  telogify: { stack?: string };
  projects: Row[];
  /** Where the certificates are listed in full. */
  linkedin?: string;
  skills: SkillGroup[];
}

/** These two have scenes of their own. */
const OWN_SCENE = ["project-candle", "project-telogify"];

/** The stored names of the skill groups, shorter. */
const GROUP_NAME: Record<string, string> = {
  "Programming Languages": "Languages",
  "AI & Machine Learning": "AI & ML",
  "Backend & Data": "Data & backend",
  Frontend: "Frontend",
  "Developer Tools": "Developer tools",
};
/**
 * The keyboard shows a selection. `keys` maps what a key says to the stored skill it stands for; `off` are stored skills
 * left out on purpose. A skill added in /admin is in neither, so it gets a key of its own; one removed there loses its key.
 */
const KEYBOARD: Record<string, { keys: readonly (readonly [label: string, stored: string | null])[]; off: readonly string[] }> = {
  "skills-programming": {
    keys: [["Python", "Python"], ["Java", "Java"], ["C", "C"], ["TypeScript", "TypeScript"], ["SQL", "SQL"]],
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
    keys: [["Git", "Git/GitHub"], ["Docker", "Docker"], ["pytest", "pytest"], ["Claude Code", null], ["Codex", null], ["Context7", null]],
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
      const chosen = (mine?.keys ?? []).filter(([, from]) => from === null || g.items.includes(from) || leftOut.has(from)).map(([label]) => ({ label }));
      const added = g.items.filter((s) => !placed.has(s)).map((label) => ({ label }));
      return { name: GROUP_NAME[g.category] ?? g.category, keys: [...chosen, ...added] };
    })
    .filter((g) => g.keys.length > 0);
}

export function homeContent(p: PortfolioContent): HomeContent {
  const [line = "", ...rest] = p.heroSubtitle.split(/\n+/).map((s) => s.trim());
  const stack = (id: string) => listed(p.projects.find((x) => x.id === id)?.techStack);
  const candle = p.projects.find((x) => x.id === "project-candle")?.links ?? [];
  return {
    hero: { line, small: rest.join(" ") },
    candle: {
      press: candle.find((l) => l.icon === "newspaper")?.url ?? STORY.candle.press,
      site: candle.find((l) => l.icon !== "newspaper")?.url ?? STORY.candle.site,
      stack: stack("project-candle"),
    },
    telogify: { stack: stack("project-telogify") },
    projects: inOrder(p.projects.filter((x) => !OWN_SCENE.includes(x.id)), ORDER.projects).map((x) => ({
      id: x.id,
      name: plain(x.title),
      note: PLAIN[x.description]?.[1],
      line: plain(x.description) || undefined,
      small: listed(x.techStack),
      href: x.githubUrl || x.links?.[0]?.url,
    })),
    linkedin: p.social.find((x) => /linkedin/i.test(x.label))?.href,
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
