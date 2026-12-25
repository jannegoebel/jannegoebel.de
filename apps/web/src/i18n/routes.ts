import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  type Language,
  type Localized,
  type ModuleKey,
  modulePath,
} from "@jg/content";

/** German is the default and has no prefix; English lives under /en. */
export const LOCALES = LANGUAGES;
export type Locale = Language;
export const DEFAULT_LOCALE: Locale = DEFAULT_LANGUAGE;

/**
 * A page's path in both languages: slugs are translated, so the language switch and hreflang
 * need the pair. Module tabs have theirs in code, collections and pages get them from the API.
 */
export type Alternates = Localized<string>;

/** The paths of a module tab, e.g. `/lebenslauf` and `/en/resume`. */
export function moduleAlternates(key: ModuleKey): Alternates {
  return { de: modulePath(key, "de"), en: modulePath(key, "en") };
}

/** `Astro.currentLocale` as one of our locales. */
export function toLocale(value: string | undefined): Locale {
  return LOCALES.find((locale) => locale === value) ?? DEFAULT_LOCALE;
}

export function otherLocale(locale: Locale): Locale {
  return locale === "de" ? "en" : "de";
}

/** Whether a navigation entry is the current page or contains it, as a subpage does. */
export function isCurrent(entryPath: string, pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  return path === entryPath || path.startsWith(`${entryPath}/`);
}

/** Canonical and hreflang links of a page, absolute as search engines require. */
export function seoLinks(alternates: Alternates, locale: Locale, websiteUrl: string) {
  const absolute = (target: Locale) => new URL(alternates[target], websiteUrl).href;
  return {
    canonical: absolute(locale),
    alternates: [
      ...LOCALES.map((target) => ({ hreflang: target as string, href: absolute(target) })),
      // For visitors whose language is neither.
      { hreflang: "x-default", href: absolute(DEFAULT_LOCALE) },
    ],
  };
}
