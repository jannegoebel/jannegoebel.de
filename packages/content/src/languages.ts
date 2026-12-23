/** German is the default and has no URL prefix; English lives under /en. */
export const LANGUAGES = ["de", "en"] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = "de";

/** A value in every language: `{ de: T, en: T }`. */
export type Localized<T> = Record<Language, T>;

/** The same value in both languages, for fields that are not translated. */
export function both<T>(value: T): Localized<T> {
  return { de: value, en: value };
}
