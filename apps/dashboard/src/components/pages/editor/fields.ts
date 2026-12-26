// Where the fields of a page are; light, without the schemas.
import { LANGUAGES, type Language } from "@jg/content/plain";

/** Problems by path with language, as the API names them (`meta.slug.en`): the text to show. */
export type FieldErrors = Record<string, string>;

/** The tab a field is on: blocks, and their list as a whole, on Content; the rest on Settings. */
export const tabOf = (path: string): "content" | "settings" =>
  path === "blocks" || path.startsWith("blocks.") ? "content" : "settings";

/**
 * The element of a field, by its path without language: `blocks.3.alt` is `page-blocks-3-alt`.
 * A block's card is `page-blocks-3`, so "Go to field" can fall back to it.
 */
export const fieldId = (path: string): string => `page-${path.replaceAll(".", "-")}`;

/** `meta.slug.de` as field and language. */
export function fieldOf(path: string): { path: string; language: Language | null } {
  const parts = path.split(".");
  const last = parts.at(-1) as Language;
  return LANGUAGES.includes(last)
    ? { path: parts.slice(0, -1).join("."), language: last }
    : { path, language: null };
}

/** Without the problems at these paths and below them: what was there has changed. */
export const withoutErrors = (errors: FieldErrors, ...touched: string[]): FieldErrors =>
  Object.fromEntries(
    Object.entries(errors).filter(([path]) => !touched.some((start) => path.startsWith(start))),
  );
