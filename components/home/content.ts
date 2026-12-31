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
    season: "The result says who won. Telogify answers the rest. Here’s its 2026 season.",
    // Typed in by hand from Telogify. Update them there and here together.
    figures: [
      { label: "Clean laps", value: "42,735" },
      { label: "Corner passes analyzed", value: "493,460" },
      { label: "Insights written from all of it", value: "127" },
    ],
    source: "From official timing data.",
    link: { label: "Visit Telogify", tip: "Open Telogify in a new tab", href: "https://www.telogify.com" },
    post: { slug: "Telogify-build", label: "Read how I built it" },
  },
  // A `post` is linked while a post with that slug is published.
  // *Stars* mark the words in bold: what a line is really about.
  coffee: {
    line: ["I", "also", "really", "like", "coffee."],
    facts: [
      { label: "Busiest month of 2026", value: "October", notes: ["42 Starbucks orders", "Go-to: iced white mocha with hazelnut"] },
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
    post: { slug: "candle-v2", label: "Read how I rebuilt it" },
  },
  toyota: {
    build: { before: "At Toyota, I built", name: "a pipeline", line: "that turns written instructions into automated test scripts." },
    retry: { before: "If a script comes out wrong", name: "it tries again.", lines: [
        "The exact error goes back to where it started, so each retry fixes *only* *what* *went* *wrong.*",
        "It works in batches, with several AI models, and keeps up with the team’s code.",
        // Both figures are in the published post.
        "Writing a test case took *3\u00a0hours.* Now it takes *25\u00a0seconds.*",
      ] },
    post: { slug: "toyota-reflection", label: "Read about my summer there" },
    // What a person writes, on the car screen. Made up for this page.
    steps: ["Play some music.", "Skip this song.", "Go back home."],
  },
  skills: ["What", "I build with"],
  projects: { title: "What else I’ve built." },
  // Jobs, schools and certificates, told as one story. Written here, not read from /admin, until the admin has fields for it.
  journey: {
    title: "How I got here.",
    sub: "The short version, in order.",
    // In the order they happened. Add a step to the last group, or a new group for a new period: the colors take turns. A date is when it began.
    // *Stars* mark what changed.
    eras: [
      [
        { date: "June 2023", head: "I got my *first* *part-time* *job.*", line: "I welcomed students, helped customers and did office work at a college prep center.", meta: "Student Worker, Karen Dillard’s College Prep" },
        { date: "March 2024", head: "I interned in *AI* *before* *college.*", line: "I trained a model to help flag sensitive data, and retraining it on its own mistakes helped lift accuracy from 22% to 90%.", meta: "Data, Analytics, and AI Intern, Q Spark Group" },
      ],
      [
        { date: "May 2025", head: "I graduated from *Plano* *West.*", line: "I played clarinet in the marching band and helped lead the AI Club.", meta: "Plano West Senior High School" },
        { date: "August 2025", head: "I committed to being a *Boilermaker.*", line: "I’m studying computer science with concentrations in machine intelligence and security, plus a statistics minor.", meta: "Purdue University" },
      ],
      [
        { date: "May 2026", head: "I spent the summer at *Toyota.*", line: "Back in Plano, I built an AI pipeline that turns written tests for car infotainment screens into automation scripts.", meta: "Software Engineering Co-op, Toyota Motor North America" },
        { date: "Now", head: "I’m working with *The* *Data* *Mine.*", line: "My team is working with Cummins to help technicians capture clearer images of engine parts.", meta: "Corporate Partners, Purdue University" },
      ],
    ],
    aside: {
      title: "Certifications *along* *the* *way.*",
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
  /** Fills the blank in "What ___ I build with". */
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

/** The stored names of the skill groups are headings. These read well in the middle of a sentence. */
const GROUP_NAME: Record<string, string> = {
  "Programming Languages": "languages",
  "AI & Machine Learning": "AI libraries",
  "Backend & Data": "backend and data",
  Frontend: "frontend",
  "Developer Tools": "tools",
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
