/** Snow falls on the whole site from December 24 to January 1, every year, by the visitor's own calendar. */
export const isSnowSeason = (d: Date) => (d.getMonth() === 11 && d.getDate() >= 24) || (d.getMonth() === 0 && d.getDate() === 1);
