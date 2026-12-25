// The snow falls on the right days, first and last included, whatever the year.
import assert from "node:assert/strict";
import { isSnowSeason } from "../lib/snow-season.ts";

const on = (y, m, d, h = 12) => isSnowSeason(new Date(y, m - 1, d, h));
for (const day of [[2026, 12, 24, 0], [2026, 12, 25], [2026, 12, 31, 23], [2027, 1, 1, 23], [2030, 12, 28]]) assert.equal(on(...day), true, day.join("-"));
for (const day of [[2026, 12, 23, 23], [2027, 1, 2, 0], [2026, 1, 24], [2026, 11, 26], [2026, 7, 1]]) assert.equal(on(...day), false, day.join("-"));
console.log("Snow season: ok");
