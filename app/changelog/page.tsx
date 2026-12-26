import type { Metadata } from "next";
import { ScrollReveal } from "@/components/scroll-reveal";
import { ENTRY_ITEM, ENTRY_MUTED } from "./entry-style";
import { PAGE_TITLE_CLASSES } from "@/components/ui/class-constants";
import { SoftFill } from "@/components/ui/soft-fill";
import { CHANGELOG, type Release } from "@/lib/changelog";
import { formatDateRange } from "@/lib/format-date-range";
import { VersionGroup } from "./version-group";

export const metadata: Metadata = { title: "Changelog — Tanish Misra" };

const formatDate = (date: string) =>
  new Date(`${date}T00:00`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

/** One group for each first number, newest first. */
const majors = [...new Set(CHANGELOG.map((r) => r.version.split(".")[0]))].map((major) => ({
  major,
  releases: CHANGELOG.filter((r) => r.version.split(".")[0] === major),
}));

/** "9 releases, since Dec 2026" for the version the site is on, "10 releases, Nov to Dec 2026" for the ones before. */
const note = (releases: Release[], current: boolean) => {
  const from = releases[releases.length - 1].date.slice(0, 7), to = releases[0].date.slice(0, 7);
  const when = formatDateRange({ startDate: from, endDate: current ? "present" : to === from ? null : to });
  return `${releases.length} ${releases.length === 1 ? "release" : "releases"}, ${when.replace(/^Since/, "since")}`;
};

export default function ChangelogPage() {
  return (
    <main id="main-content" tabIndex={-1} className="relative z-0 isolate px-6 pb-24 pt-12 md:py-24">
      <div className="mx-auto max-w-3xl">
        <h1 className={PAGE_TITLE_CLASSES}>Changelog</h1>
        <div className="mt-12 border-t border-border">
          {majors.map(({ major, releases }, i) => (
            <VersionGroup key={major} major={major} note={note(releases, i === 0)} startOpen={i === 0}>
              <ol className="flex flex-col pb-6">
                {releases.map(({ version, date, changes }) => (
                  <li key={version} id={`v${version}`} className={`${ENTRY_ITEM} scroll-mt-44`}>
                    <SoftFill />
                    <ScrollReveal>
                      <div className="grid gap-2 md:grid-cols-[25%_1fr] md:gap-8">
                        <time dateTime={date} className={`text-sm tabular-nums md:pt-1 ${ENTRY_MUTED}`}>
                          {formatDate(date)}
                        </time>
                        <div>
                          <h3 className="font-display text-xl/[1.4] font-extrabold tabular-nums tracking-tight text-fg">{version}</h3>
                          <ul className="mt-2 space-y-1.5 text-muted">
                            {changes.map((change) => (
                              <li key={change}>{change}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </ScrollReveal>
                  </li>
                ))}
              </ol>
            </VersionGroup>
          ))}
        </div>
      </div>
    </main>
  );
}
