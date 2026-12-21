/** German is the default and has no prefix; English lives under /en. */
export const LOCALES = ["de", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "de";

/**
 * Each page's path per language: slugs are translated, so the language switch and hreflang need
 * the pair. Static until modules and collections bring their slugs from the API (phase 2).
 */
export const PATHS = {
  home: { de: "/", en: "/en" },
  jannegram: { de: "/jannegram", en: "/en/jannegram" },
  projects: { de: "/projekte", en: "/en/projects" },
  resume: { de: "/lebenslauf", en: "/en/resume" },
  contact: { de: "/kontakt", en: "/en/contact" },
  imprint: { de: "/impressum", en: "/en/imprint" },
  privacy: { de: "/datenschutz", en: "/en/privacy" },
} as const satisfies Record<string, Record<Locale, string>>;
export type Page = keyof typeof PATHS;

/** `Astro.currentLocale` as one of our locales. */
export function toLocale(value: string | undefined): Locale {
  return LOCALES.find((locale) => locale === value) ?? DEFAULT_LOCALE;
}

export function otherLocale(locale: Locale): Locale {
  return locale === "de" ? "en" : "de";
}

/** Canonical and hreflang links of a page, absolute as search engines require. */
export function seoLinks(page: Page, locale: Locale, websiteUrl: string) {
  const absolute = (target: Locale) => new URL(PATHS[page][target], websiteUrl).href;
  return {
    canonical: absolute(locale),
    alternates: [
      ...LOCALES.map((target) => ({ hreflang: target as string, href: absolute(target) })),
      // For visitors whose language is neither.
      { hreflang: "x-default", href: absolute(DEFAULT_LOCALE) },
    ],
  };
}
