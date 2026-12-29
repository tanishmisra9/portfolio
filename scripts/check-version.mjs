// The version rule (CLAUDE.md "Versioning"): package.json is the release number, lib/changelog.ts records it, and
// shipped code never changes without a new one.
// Usage: npm run check:version [-- <base>]   (base defaults to origin/main; compares it with the working tree)
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { CHANGELOG } from "../lib/changelog.ts";

const SHIPPED = [
  "app", "components", "lib", "db", "public", "types",
  "middleware.ts", "next.config.ts", "tailwind.config.ts", "postcss.config.mjs", "package-lock.json",
  ":(exclude,glob)**/*.md",
];

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const errors = [];

if (CHANGELOG[0].version !== version) {
  errors.push(`package.json is ${version} but the top of lib/changelog.ts is ${CHANGELOG[0].version}.`);
}

const num = (v) => {
  // The optional fourth number is a tweak; a tweak of 0 is never written.
  const m = /^(\d+)\.(\d+)\.(\d+)(?:\.([1-9]\d*))?$/.exec(v);
  if (!m) errors.push(`"${v}" is not a major.minor.patch[.tweak] version (a tweak of 0 is left off).`);
  return m ? Number(m[1]) * 1e12 + Number(m[2]) * 1e8 + Number(m[3]) * 1e4 + Number(m[4] ?? 0) : 0;
};
CHANGELOG.forEach((release, i) => {
  num(release.version);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(release.date)) errors.push(`${release.version}: date must be YYYY-MM-DD.`);
  if (!release.changes.length) errors.push(`${release.version}: no changes listed.`);
  const older = CHANGELOG[i + 1];
  if (!older) return;
  if (num(release.version) <= num(older.version)) errors.push(`${release.version} must be higher than ${older.version}.`);
  // Dates rise within one major version only: 2.x is still released from main while 3.x is being built.
  const major = (v) => v.split(".")[0], same = CHANGELOG.slice(i + 1).find((o) => major(o.version) === major(release.version));
  if (same && release.date < same.date) errors.push(`${release.version} is dated before ${same.version}.`);
});

const base = process.argv[2] || "origin/main";
let oldVersion;
try {
  oldVersion = JSON.parse(git("show", `${base}:package.json`)).version;
} catch {
  console.log(`No base commit "${base}" (new branch or first push): skipping the bump check.`);
}
if (oldVersion !== undefined) {
  const changed = [
    git("diff", "--name-only", base, "--", ...SHIPPED),
    git("ls-files", "--others", "--exclude-standard", "--", ...SHIPPED),
  ].filter(Boolean).join("\n");
  if (changed && num(version) <= num(oldVersion)) {
    errors.push(`Shipped code changed since ${base} but the version is still ${version}. Bump it:\n${changed}`);
  }
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`Version ${version} OK.`);
