// The history shown at /changelog, newest first. The top version must equal package.json's
// (`npm run check:version`). Plain module, no `@/` imports: the check script runs it with Node.

export type Release = { version: string; date: string; changes: string[] };

export const CHANGELOG: Release[] = [
  {
    version: "3.7.7",
    date: "2026-12-31",
    changes: [
      "On the home page, the keyboard rises out of the green page with 25 seconds on it.",
      "The coffee scrolls at nearly the speed of your hand, and turns dark in swirls before the candle, without a blurred line across the page.",
      "Candle's three links are the same size, and the names under what people said about Telogify have more room.",
    ],
  },
  {
    version: "3.7.6",
    date: "2026-12-31",
    changes: [
      "Telogify explains how it works on a lap drawn as tall as the cars are fast: the laps of the 2026 season, the corners compared in them, and the insights that come out.",
      "What people around Formula 1 said about it is set large, and each quote goes by at its own pace.",
      "Telogify's red has depth: darker edges, soft reflections that move with the scroll, a little grain and traces of rubber.",
      "The words of \"I also really like coffee.\" float more freely.",
    ],
  },
  {
    version: "3.7.5",
    date: "2026-12-31",
    changes: [
      "What was read in “How I got here” hangs at different heights, sides and distances instead of in rows, and passes at a more even speed.",
      "Out of focus, points of light narrow towards the edges of the window, as in a real lens.",
      "The certifications are larger and share one left edge.",
      "The camera is darker, with softer light on it and brighter edges, and turns faster.",
      "“All photos” and “Stay in touch” on the home page are larger.",
    ],
  },
  {
    version: "3.7.4",
    date: "2026-12-31",
    changes: [
      "Toyota ends on what the pipeline saves: the test that passes opens into a page of its own, where 3 hours count down to 25 seconds.",
      "The car screen stands on a dashboard, with the road running out ahead of it.",
      "Coffee is shorter: 42 orders in October, then how much studying got done over them, with less ice on the way down.",
      "Candle sets behind the dashboard of the car like a sun, instead of going dark, and its links are easier to tell apart.",
      "The keyboard has one heading, with the kind of tool underneath.",
      "There are fewer rows of \"really\", the car picks up the red around it, and its smoke tears into streaks.",
      "The link to the F1 page stands with the other Telogify links.",
    ],
  },
  {
    version: "3.7.3.1",
    date: "2026-12-31",
    changes: [
      "A click on the opening letters hits about twice as hard.",
      "Text no longer fades out in the middle of the screen, from Telogify to the projects: it simply scrolls away.",
      "Scrolling is more even: it no longer sticks at each coffee fact, or at Candle, Toyota and the skills.",
      "The coffee order fits on one line on wide windows.",
    ],
  },
  {
    version: "3.7.3",
    date: "2026-12-31",
    changes: [
      "Text in the changelog no longer shows behind the menu after it has scrolled past the version heading.",
      "The camera is lighter to draw, above all by day, and keeps up with a quick scroll.",
    ],
  },
  {
    version: "3.7.2",
    date: "2026-12-31",
    changes: [
      "A click on the opening letters has more weight: they give under it, the moment the button goes down.",
      "Gliding back to the top makes one soft sound instead of pieces of every sound on the way.",
      "“Back to top” in the footer glides like the logo does.",
      "“How I got here” has a subtitle.",
    ],
  },
  {
    version: "3.7.1",
    date: "2026-12-31",
    changes: [
      "The way out of the lens is shorter: straight back first, then one sweep over the camera, closer than before.",
      "The metal of the camera no longer shows square patches in its shine.",
    ],
  },
  {
    version: "3.7.0",
    date: "2026-12-31",
    changes: [
      "The photos on the home page are on strips of film now.",
      "Every strip keeps sliding sideways for as long as you scroll past it.",
    ],
  },
  {
    version: "3.6.9",
    date: "2026-12-31",
    changes: [
      "The home page no longer freezes partway down on a phone held sideways.",
      "The rest of the 3D no longer waits for the camera to download on a slow connection.",
      "Shared links now preview the home page as it looks today.",
      "Old links to the experience, education and certifications sections land on “How I got here”.",
      "A click beside the melted name is heard too.",
    ],
  },
  {
    version: "3.6.8",
    date: "2026-12-31",
    changes: [
      "Scrolling back up shows the section above at the top; press it to glide there.",
      "A click on the opening screen now just nudges the letters of the name, with no rings.",
      "The letters of the name turn a little more as they float.",
      "The menu has no shading behind it on any page.",
      "The holiday snow falls faster.",
    ],
  },
  {
    version: "3.6.7",
    date: "2026-12-31",
    changes: [
      "“How I got here” now ends in one pull-back: the view you were reading turns out to be the reflection in a lens.",
      "The camera around that lens is now black and three-dimensional.",
      "You fly round it up close, along the lens and over its dials, to the photos on the screen at its back.",
      "The screen looks like a live view until you are through it and in among the photos.",
      "What is out of focus in “How I got here” shows round points of light again.",
      "“I take pictures, too.” appears once you have zoomed in to the photos, with more room above it.",
      "A quick scroll plays the flight round the camera through instead of jumping over it.",
    ],
  },
  {
    version: "3.6.6",
    date: "2026-12-31",
    changes: [
      "“Beyond the classroom” is now “Certifications along the way”.",
      "The list of certificates is centred.",
      "The lists of technologies now begin with “Built with”.",
      "“How I got here” and the certificates separate their details with commas.",
      "Java and C come earlier on the keyboard of skills.",
      "The C key has its logo.",
    ],
  },
  {
    version: "3.6.5",
    date: "2026-12-31",
    changes: [
      "Ice now rings in a glass, and the coffee is a real recording of a drink being poured.",
      "The coffee is lighter in dark mode.",
      "My coffee order is now given with its hazelnut.",
      "A click or tap makes a small sound all the way down the page, not only on the opening screen.",
    ],
  },
  {
    version: "3.6.4",
    date: "2026-12-31",
    changes: [
      "On the home page, Candle has a more lifelike flame and candle, and it lights with the strike of a match.",
      "The candle slowly melts while you stay with it, and a little wax runs down its side.",
    ],
  },
  {
    version: "3.6.3",
    date: "2026-12-30",
    changes: [
      "On the home page, earlier moments of “How I got here” stay close by, with the faint color edges a camera lens gives what is out of focus.",
      "The focus now and then slips for an instant as a new moment arrives.",
      "The list of courses and certificates has its own turn, after the last moment has moved away.",
      "The photos arrive without a sound.",
    ],
  },
  {
    version: "3.6.2",
    date: "2026-12-28",
    changes: [
      "“How I got here” on the home page hangs in one dark space that you move through as you scroll. What you have read settles in the distance, smaller and out of focus.",
      "At its end the view turns out to be the glass of a camera, an illustration that the photos then gather around and cover.",
      "Clicking or tapping around the name sends a pulse through its letters.",
      "A new section sliding over no longer makes a sound.",
    ],
  },
  {
    version: "3.6.1",
    date: "2026-12-27",
    changes: [
      "The home page tells jobs, schools and certificates as one short story, “How I got here”, in place of three lists.",
      "Certificates and courses are a short list, with how far each one is.",
    ],
  },
  {
    version: "3.6.0",
    date: "2026-12-27",
    changes: [
      "The name on the home page floats around the line in the middle, drifting gently and leaning toward the pointer.",
      "The line under the name is centred again.",
      "The arrow to the end on the home page's opening screen is gone.",
    ],
  },
  {
    version: "3.5.1",
    date: "2026-12-27",
    changes: ["On the home page the two names move more while you wait: quicker, springier steps that ripple across."],
  },
  {
    version: "3.5.0",
    date: "2026-12-27",
    changes: ["A small arrow on the home page's opening screen goes straight to the end."],
  },
  {
    version: "3.4.4",
    date: "2026-12-27",
    changes: [
      "On the home page the line between the two names sits in the middle of them, and stays there as the letters move.",
      "Pressing TM eases back to the top instead of jumping.",
    ],
  },
  {
    version: "3.4.3",
    date: "2026-12-27",
    changes: [
      "On the home page the blob gives way under the pointer or a finger, and you can hear it.",
      "The car's engine idles when you stop scrolling.",
      "The knock as \"like f1\" appears and the puff as the candle goes out are gone.",
      "The note for each big figure waits until the figure can be read.",
    ],
  },
  {
    version: "3.4.2.1",
    date: "2026-12-27",
    changes: ["On the home page the line between the two names has more room, and the first line of the wall of words reaches the edge."],
  },
  {
    version: "3.4.2",
    date: "2026-12-27",
    changes: ["On the home page the two names melt into one blob and rise away again. They stay solid until you scroll."],
  },
  {
    version: "3.4.1",
    date: "2026-12-26",
    changes: [
      "On the home page the two names stay solid: they grow to meet and slide away instead of melting.",
      "The line between the two names holds still.",
      "The light and dark button has a new animated sun and moon.",
    ],
  },
  {
    version: "3.4.0",
    date: "2026-12-26",
    changes: [
      "The menu no longer sits on a strip. It is only words and icons on the page, and they change color with what is behind them so they can always be read.",
      "The drawings on the home page run up to the top of the screen, behind the menu.",
      "The line between the two names bends and stretches letter by letter with the names around it.",
    ],
  },
  {
    version: "3.3.1",
    date: "2026-12-26",
    changes: [
      "The car screen on the home page no longer plays an extra tone each time its steps start over.",
      "The keyboard heading has no gap or overlap when fonts arrive late.",
    ],
  },
  {
    version: "3.3.0",
    date: "2026-12-26",
    changes: ["The changelog is grouped by version, and each version can be opened and closed."],
  },
  {
    version: "3.2.0",
    date: "2026-12-26",
    changes: ["The home page has sound as you scroll. It starts after your first click, tap or key press."],
  },
  {
    version: "3.1.3",
    date: "2026-12-26",
    changes: [
      "With reduced motion, sections you've already passed no longer turn up empty when the setting changes, and pressed keys come back up.",
    ],
  },
  {
    version: "3.1.2.1",
    date: "2026-12-26",
    changes: ["The candle now rises in front of the last of the coffee instead of appearing from nowhere."],
  },
  {
    version: "3.1.2",
    date: "2026-12-26",
    changes: [
      "Every bit of scroll on the home page now does something; the halt between Telogify and the ice is gone.",
      "In browsers without 3D, the F1 part moves as you scroll, and the opening line no longer stays behind after a jump.",
    ],
  },
  {
    version: "3.1.1",
    date: "2026-12-25",
    changes: [
      "Photos that fail to load on the home page are tried again.",
      "The home page measures itself again when its fonts arrive late, the window changes width or it moves to a sharper screen.",
      "The coffee headline stays long enough to read, and tapping the name quickly no longer plays a team radio clip.",
    ],
  },
  {
    version: "3.1.0.1",
    date: "2026-12-25",
    changes: ["The wall of \"really\" now ends in a full line."],
  },
  {
    version: "3.1.0",
    date: "2026-12-25",
    changes: [
      "The line between my two names now moves with them.",
      "The coffee facts hold for a moment, so a quick scroll no longer skips them.",
      "Projects, experience, education and certifications each have their own color again, and links have more room.",
      "The Toyota text appears from top to bottom instead of sentence by sentence.",
    ],
  },
  {
    version: "3.0.1",
    date: "2026-12-25",
    changes: ["The home page and footer fit low windows, such as a phone held sideways."],
  },
  {
    version: "3.0.0",
    date: "2026-12-25",
    changes: [
      "The home page is new: one long scroll through what I build and like, with a car, a coffee, a candle and a keyboard drawn in code.",
      "Projects, experience, education and certifications are now full-width sheets you scroll through, and the page ends in a wall of photos.",
      "The name on the home page stretches toward your cursor, melts as you scroll, and wobbles when you click it.",
    ],
  },
  {
    version: "2.4.0",
    date: "2026-12-27",
    changes: ["Certifications can now be put in order in the admin, with arrows or by dragging."],
  },
  {
    version: "2.3.0.1",
    date: "2026-12-25",
    changes: ["The holiday snow falls faster."],
  },
  {
    version: "2.3.0",
    date: "2026-12-25",
    changes: ["It snows on every page from December 24 to January 1."],
  },
  {
    version: "2.2.3",
    date: "2026-12-21",
    changes: ["The home page no longer builds itself with cursors; it is back to the previous look."],
  },
  {
    version: "2.2.2",
    date: "2026-12-20",
    changes: ["The home page build is smooth again while scrolling: it speeds up only slightly, and anything you've already passed fades in."],
  },
  {
    version: "2.2.1",
    date: "2026-12-20",
    changes: ["The home page build now speeds up as you scroll, so it's finished before you get there."],
  },
  {
    version: "2.2.0",
    date: "2026-12-17",
    changes: [
      "The home page now builds itself: a crew of cursors draws the name, sections and cards as you reach them.",
    ],
  },
  {
    version: "2.1.2",
    date: "2026-12-17",
    changes: [
      "On Photos, a fast scroll now eases into the first screen of the day of light instead of flashing to dark.",
    ],
  },
  {
    version: "2.1.1",
    date: "2026-12-17",
    changes: [
      "Content now fades in with a soft blur and a slight zoom instead of sliding in from the left, and thought posts fade in as you scroll.",
    ],
  },
  {
    version: "2.1.0",
    date: "2026-12-02",
    changes: [
      "The site now has a version number, in the footer, and this changelog.",
    ],
  },
  {
    version: "2.0.0",
    date: "2026-11-28",
    changes: [
      "Redesigned the whole site: faster and more accessible, with a new footer and privacy and legal pages.",
      "Photos became a scroll through a day of light, with pencil strokes you can hear.",
      "The blog became Thoughts; its pictures and album photos open full-screen, and you can step through them.",
      "The pit stop on my name is now four tires, and sometimes it goes wrong.",
    ],
  },
  {
    version: "1.10.1",
    date: "2026-11-10",
    changes: [
      "Gave the /f1 intro sound, matched it to the theme, and fixed it on phones.",
    ],
  },
  {
    version: "1.10.0",
    date: "2026-11-09",
    changes: [
      "Added /f1, an intro built around the start lights.",
    ],
  },
  {
    version: "1.9.1",
    date: "2026-09-21",
    changes: [
      "Large photos upload reliably, publishing is faster, and deleted pages now disappear.",
    ],
  },
  {
    version: "1.9.0",
    date: "2026-09-12",
    changes: [
      "Moved the content into a database, with an admin to edit and publish it.",
    ],
  },
  {
    version: "1.8.1",
    date: "2026-08-09",
    changes: [
      "Fixed the header flickering when switching themes in Safari.",
    ],
  },
  {
    version: "1.8.0",
    date: "2026-08-08",
    changes: [
      "Added light mode.",
    ],
  },
  {
    version: "1.7.0",
    date: "2026-08-07",
    changes: [
      "Added a blog.",
    ],
  },
  {
    version: "1.6.2",
    date: "2026-08-04",
    changes: [
      "Grouped certifications into programs you can expand, and added tooltips.",
      "Switched to the browser’s own scrolling, in place of a smooth-scroll library.",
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
