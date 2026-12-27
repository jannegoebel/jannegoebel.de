import type { Language, Localized } from "./localized.ts";

/**
 * Where a module appears:
 * - `fixed`: always in the navigation, at its edge (Home)
 * - `sortable`: in the navigation, ordered and shown or hidden in the dashboard
 * - `footer`: always in the footer (contact), the legal texts as soon as they are published
 * - `hidden`: never linked, only reachable by its address (Quiz)
 */
export type ModulePlacement = "fixed" | "sortable" | "footer" | "hidden";

export type ModuleDefinition = {
  /** The entry's text in the navigation or footer. */
  label: Localized<string>;
  /** The path segment per language; empty for Home. */
  slug: Localized<string>;
  placement: ModulePlacement;
};

/**
 * The modules with a page of their own: defined in code, not in the dashboard. The navigation
 * stores only order and visibility of the `sortable` ones. The website shows those it has a view
 * for (`apps/web/src/lib/modules.ts`); the others lead to the 404 page.
 */
export const MODULES = {
  home: { label: { de: "Home", en: "Home" }, slug: { de: "", en: "" }, placement: "fixed" },
  jannegram: {
    label: { de: "Jannegram", en: "Jannegram" },
    slug: { de: "jannegram", en: "jannegram" },
    placement: "sortable",
  },
  resume: {
    label: { de: "Lebenslauf", en: "Resume" },
    slug: { de: "lebenslauf", en: "resume" },
    placement: "sortable",
  },
  quiz: {
    label: { de: "Wer hat gefragt?", en: "Cause nobody asked" },
    slug: { de: "wer-hat-gefragt", en: "cause-nobody-asked" },
    placement: "hidden",
  },
  imprint: {
    label: { de: "Impressum", en: "Imprint" },
    slug: { de: "impressum", en: "imprint" },
    placement: "footer",
  },
  privacy: {
    label: { de: "Datenschutz", en: "Privacy" },
    slug: { de: "datenschutz", en: "privacy" },
    placement: "footer",
  },
  contact: {
    label: { de: "Kontakt", en: "Contact" },
    slug: { de: "kontakt", en: "contact" },
    placement: "footer",
  },
} as const satisfies Record<string, ModuleDefinition>;

export type ModuleKey = keyof typeof MODULES;

export const MODULE_KEYS = Object.keys(MODULES) as ModuleKey[];

/** The modules the dashboard lists in the navigation settings, in their default order. */
export const SORTABLE_MODULES = MODULE_KEYS.filter((key) => MODULES[key].placement === "sortable");

/** What the footer links, in its order; a legal text only once it is published. */
export const FOOTER_MODULES = MODULE_KEYS.filter((key) => MODULES[key].placement === "footer");

/** The legal texts in the footer's order; they cannot be hidden, but show only once published. */
export const LEGAL_PAGE_KEYS = ["imprint", "privacy"] as const satisfies readonly ModuleKey[];
export type LegalPageKey = (typeof LEGAL_PAGE_KEYS)[number];

export function isLegalPage(key: ModuleKey): key is LegalPageKey {
  return (LEGAL_PAGE_KEYS as readonly ModuleKey[]).includes(key);
}

/**
 * A path of the website: German without a prefix, English under `/en`.
 * `pathOf("en", "projects", "personal-v2")` → `/en/projects/personal-v2`, `pathOf("de")` → `/`.
 */
export function pathOf(language: Language, ...segments: string[]): string {
  const all = [...(language === "de" ? [] : [language]), ...segments];
  return `/${all.filter(Boolean).join("/")}`;
}

/** A module's path: `/lebenslauf`, `/en/resume`, `/` and `/en` for Home. */
export function modulePath(key: ModuleKey, language: Language): string {
  return pathOf(language, MODULES[key].slug[language]);
}

/** The module whose first path segment is `slug` in `language`; Home has none. */
export function moduleOf(slug: string, language: Language): ModuleKey | null {
  return MODULE_KEYS.find((key) => slug !== "" && MODULES[key].slug[language] === slug) ?? null;
}
