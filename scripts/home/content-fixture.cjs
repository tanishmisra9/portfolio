// Made-up content, so the page can be built and graded without the database: `NODE_OPTIONS="--require ./scripts/home/content-fixture.cjs"`.
// It answers the database driver's requests itself. Nobody here exists. Long names and full lists are on purpose.
const NAMES = ["Alpha Works", "Beta Research Institute", "Gamma", "Delta Community Project"];
const span = (i) => ({ startDate: `202${i}-01`, endDate: `202${i}-08` });
const SKILLS = {
  "skills-programming": ["Python", "TypeScript", "Java", "C", "SQL"],
  "skills-ml": ["PyTorch", "Transformers", "LangGraph", "spaCy", "pgvector"],
  "skills-backend-data": ["PostgreSQL", "FastAPI", "Pandas"],
  "skills-frontend": ["React", "Next.js", "Tailwind CSS"],
  "skills-tools": ["Git", "Docker", "pytest", "Codex"],
};
const photo = (album, i) => ({ src: i % 2 ? "/home-preview.jpg" : "/heart.png", alt: `Test photo ${album}-${i}`, width: [3000, 2000, 3600][i % 3], height: [2000, 3000, 2400][i % 3] });
const data = {
  portfolio: {
    name: "Test Person", heroSubtitle: "A made-up page for tests.", aboutBio: "",
    experience: NAMES.slice(0, 3).map((org, i) => ({ id: `job-${i}`, org, role: "Engineer", tags: ["One", "Two"], ...span(i) })),
    education: NAMES.slice(1, 3).map((institution, i) => ({ id: `edu-${i}`, institution, credential: `Degree ${i}`, ...span(i) })),
    projects: NAMES.map((title, i) => ({ id: `project-${i}`, title, description: "Does a made-up thing for the people who need it.", techStack: ["Python", "SQL"], githubUrl: "https://example.com" })),
    skills: Object.entries(SKILLS).map(([id, items]) => ({ id, category: id.slice(7), items })),
    certifications: NAMES.map((title, i) => ({ id: `cert-${i}`, title, issuer: "Issuer", credentialUrl: "https://example.com", skills: ["Testing"] })),
    social: [{ id: "mail", label: "Email", href: "mailto:test@example.com", display: "test@example.com" }],
  },
  collections: ["one", "two", "three"].map((slug) => ({ slug, title: slug, description: "", coverImage: "/heart.png", photos: Array.from({ length: 15 }, (_, i) => photo(slug, i)) })),
  quotes: [{ id: "q", text: "A test." }],
  posts: [{ slug: "test-post", title: "Test post", date: "2026-01-01", description: "", content: "Test." }],
};

const real = globalThis.fetch;
globalThis.fetch = async (url, how) => {
  if (!/\/sql$/.test(String(url))) return real(url, how);
  const query = JSON.parse(how.body).query, columns = [...query.split(" from ")[0].matchAll(/"(\w+)"/g)].map((m) => m[1]);
  const row = { id: 1, data: JSON.stringify(data), published_at: "2026-01-01T00:00:00Z" }, rows = /"published_snapshot"/.test(query) ? [columns.map((c) => (c in row ? row[c] : null))] : [];
  return Response.json({ command: "SELECT", rowCount: rows.length, rowAsArray: true, rows, fields: columns.map((name) => ({ name, dataTypeID: 25 })) });
};
