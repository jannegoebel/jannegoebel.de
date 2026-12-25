/** Days are German ones: a page published at 00:30 in Berlin carries that day, not the one before. */
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });

/** `2026-12-25` for a moment of that day in Berlin. */
export const dayOf = (date: Date): string => DAY.format(date);
