// The history shown at /changelog, newest first. The top version must equal package.json's
// (`npm run check:version`). Plain module, no `@/` imports: the check script runs it with Node.

export type Release = { version: string; date: string; changes: string[] };

export const CHANGELOG: Release[] = [
  {
    version: "2.2.0",
    date: "2026-12-02",
    changes: [
      "The site now has a version number, in the footer, and this changelog.",
    ],
  },
  {
    version: "2.1.1",
    date: "2026-11-28",
    changes: [
      "Fixed album titles when reduced motion is turned on.",
    ],
  },
  {
    version: "2.1.0",
    date: "2026-11-28",
    changes: [
      "Step through the pictures in a post with the arrow keys, buttons or a swipe.",
      "Album photos now open in the same full-screen view.",
    ],
  },
  {
    version: "2.0.2",
    date: "2026-11-28",
    changes: [
      "Small admin fixes: sign-in starts on the username field, and saving no longer shifts the radio list.",
    ],
  },
  {
    version: "2.0.1",
    date: "2026-11-28",
    changes: [
      "Centred the back-to-top button on phones, and put it first for keyboards and screen readers.",
      "Entries on the home page no longer dim as you scroll on a phone.",
    ],
  },
  {
    version: "2.0.0",
    date: "2026-11-28",
    changes: [
      "Redesigned the whole site: Poppins, sharp rectangles, solid headings and one shared hover fill.",
      "Photos became a scroll through a day of light, with pencil strokes you can hear.",
      "The pit stop on my name is now four tires, and sometimes it goes wrong.",
      "The blog became Thoughts, with a list of sections and full-screen pictures.",
      "A new footer, with privacy and legal pages.",
      "Faster pages: less script and fewer fonts to download, and photos sized to the screen.",
      "Smoother scrolling and far less work while idle, especially on phones.",
      "Accessibility, reliability and security fixes.",
    ],
  },
  {
    version: "1.11.1",
    date: "2026-11-10",
    changes: [
      "Gave the /f1 intro sound, matched it to the theme, and fixed it on phones.",
    ],
  },
  {
    version: "1.11.0",
    date: "2026-11-09",
    changes: [
      "Added /f1, an intro built around the start lights.",
    ],
  },
  {
    version: "1.10.1",
    date: "2026-09-21",
    changes: [
      "Large photos upload reliably, publishing is faster, and deleted pages now disappear.",
    ],
  },
  {
    version: "1.10.0",
    date: "2026-09-12",
    changes: [
      "Moved the content into a database, with an admin to edit and publish it.",
    ],
  },
  {
    version: "1.9.1",
    date: "2026-08-09",
    changes: [
      "Fixed the header flickering when switching themes in Safari.",
    ],
  },
  {
    version: "1.9.0",
    date: "2026-08-08",
    changes: [
      "Added light mode.",
    ],
  },
  {
    version: "1.8.0",
    date: "2026-08-07",
    changes: [
      "Added a blog.",
    ],
  },
  {
    version: "1.7.1",
    date: "2026-08-04",
    changes: [
      "Switched to the browser’s own scrolling, in place of a smooth-scroll library.",
    ],
  },
  {
    version: "1.7.0",
    date: "2026-08-04",
    changes: [
      "Grouped certifications into programs you can expand, and added tooltips.",
    ],
  },
  {
    version: "1.6.1",
    date: "2026-06-26",
    changes: [
      "Removed dead code and simplified what was left.",
    ],
  },
  {
    version: "1.6.0",
    date: "2026-06-13",
    changes: [
      "Added Quotes, a cloud of type that rearranges itself on every visit.",
    ],
  },
  {
    version: "1.5.1",
    date: "2026-05-31",
    changes: [
      "The radio now works with a triple tap on phones, and plays every clip before repeating.",
    ],
  },
  {
    version: "1.5.0",
    date: "2026-05-28",
    changes: [
      "Hid an easter egg: type “boxbox” to hear F1 team radio.",
    ],
  },
  {
    version: "1.4.1",
    date: "2026-05-26",
    changes: [
      "An accessibility pass: a skip link, better contrast and visible keyboard focus.",
    ],
  },
  {
    version: "1.4.0",
    date: "2026-05-01",
    changes: [
      "Added “Surprise me” to Photos.",
    ],
  },
  {
    version: "1.3.1",
    date: "2026-04-27",
    changes: [
      "Made the New York effect much simpler and faster.",
    ],
  },
  {
    version: "1.3.0",
    date: "2026-04-26",
    changes: [
      "Albums got their own effects: snow, fog, fireworks, flag colors and a New York tribute.",
    ],
  },
  {
    version: "1.2.2",
    date: "2026-04-23",
    changes: [
      "Added error and not-found pages, and fixed keyboard and reduced-motion problems.",
    ],
  },
  {
    version: "1.2.1",
    date: "2026-04-22",
    changes: [
      "Photos load faster, in smaller modern image formats.",
    ],
  },
  {
    version: "1.2.0",
    date: "2026-04-12",
    changes: [
      "Added the Super Max collection, with its own flyby.",
    ],
  },
  {
    version: "1.1.1",
    date: "2026-04-10",
    changes: [
      "The home and Photos pages start up faster.",
    ],
  },
  {
    version: "1.1.0",
    date: "2026-04-09",
    changes: [
      "Added a photography gallery with a title that flashes like a camera.",
    ],
  },
  {
    version: "1.0.0",
    date: "2026-04-08",
    changes: [
      "The first version: a one-page portfolio, with a pit stop on my name.",
    ],
  },
];
