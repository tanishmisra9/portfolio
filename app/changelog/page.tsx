import type { Metadata } from "next";
import { ScrollReveal } from "@/components/scroll-reveal";
import { ENTRY_ITEM, ENTRY_MUTED } from "@/components/sections/entry-style";
import { PAGE_TITLE_CLASSES } from "@/components/ui/class-constants";
import { SoftFill } from "@/components/ui/soft-fill";
import { CHANGELOG } from "@/lib/changelog";

export const metadata: Metadata = { title: "Changelog — Tanish Misra" };

const formatDate = (date: string) =>
  new Date(`${date}T00:00`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

export default function ChangelogPage() {
  return (
    <main id="main-content" tabIndex={-1} className="relative z-0 isolate px-6 pb-24 pt-12 md:py-24">
      <div className="mx-auto max-w-3xl">
        <h1 className={PAGE_TITLE_CLASSES}>Changelog</h1>
        <ol className="mt-12 flex flex-col">
          {CHANGELOG.map(({ version, date, changes }) => (
            <li key={version} id={`v${version}`} className={`${ENTRY_ITEM} scroll-mt-24`}>
              <SoftFill />
              <ScrollReveal>
                <div className="grid gap-2 md:grid-cols-[25%_1fr] md:gap-8">
                  <time dateTime={date} className={`text-sm tabular-nums md:pt-1 ${ENTRY_MUTED}`}>
                    {formatDate(date)}
                  </time>
                  <div>
                    <h2 className="font-display text-xl/[1.4] font-extrabold tabular-nums tracking-tight text-fg">{version}</h2>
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
      </div>
    </main>
  );
}
