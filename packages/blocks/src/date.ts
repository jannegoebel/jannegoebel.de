import type { Language } from "@jg/content";

const DATE_FORMATS: Record<Language, Intl.DateTimeFormat> = {
  de: new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" }),
  en: new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }),
};

/** A day (`2026-12-19`) as the page's language writes it: `19.12.2026`, `Dec 19, 2026`. */
export function formatDate(day: string, language: Language) {
  const date = new Date(`${day}T00:00:00Z`);
  // A year still being typed in the dashboard; the API stores only days that exist.
  return Number.isNaN(date.getTime()) ? day : DATE_FORMATS[language].format(date);
}
