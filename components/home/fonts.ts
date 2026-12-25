import localFont from "next/font/local";

/** Only the home page uses these two. Sans for the work, serif for the person. */
export const sans = localFont({
  // Everything bold on this page is one weight, so the 600 file answers for all of them and nothing is emboldened artificially.
  src: [
    { path: "./fonts/geist-latin-400-normal.woff2", weight: "400" },
    { path: "./fonts/geist-latin-600-normal.woff2", weight: "500 900" },
  ],
  variable: "--home-sans",
  display: "swap",
});
export const serif = localFont({
  src: [{ path: "./fonts/source-serif-4-latin-500-normal.woff2", weight: "100 900" }],
  variable: "--home-serif",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});
