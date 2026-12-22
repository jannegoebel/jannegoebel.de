import type { Language, Localized } from "./localized.ts";

/**
 * Where a module appears:
 * - `fixed`: always in the navigation, at its edge (Home)
 * - `sortable`: in the navigation, ordered and shown or hidden in the dashboard
 * - `footer`: always in the footer (the legal texts)
 * - `hidden`: never linked, only reachable by its address (Quiz)
 */
export type ModulePlacement = "fixed" | "sortable" | "footer" | "hidden";

export type ModuleDefinition = {
  /** The path segment per language; empty for Home. */
  slug: Localized<string>;
  placement: ModulePlacement;
};

/**
 * The modules with a page of their own: defined in code, not in the dashboard. The navigation
 * stores only order and visibility of the `sortable` ones. Until phase 5 builds them, their
 * entries lead to the 404 page.
 */
export const MODULES = {
  home: { slug: { de: "", en: "" }, placement: "fixed" },
  jannegram: { slug: { de: "jannegram", en: "jannegram" }, placement: "sortable" },
  resume: { slug: { de: "lebenslauf", en: "resume" }, placement: "sortable" },
  contact: { slug: { de: "kontakt", en: "contact" }, placement: "sortable" },
  quiz: { slug: { de: "wer-hat-gefragt", en: "cause-nobody-asked" }, placement: "hidden" },
  imprint: { slug: { de: "impressum", en: "imprint" }, placement: "footer" },
  privacy: { slug: { de: "datenschutz", en: "privacy" }, placement: "footer" },
} as const satisfies Record<string, ModuleDefinition>;

export type ModuleKey = keyof typeof MODULES;

export const MODULE_KEYS = Object.keys(MODULES) as ModuleKey[];

/** The modules the dashboard lists in the navigation settings, in their default order. */
export const SORTABLE_MODULES = MODULE_KEYS.filter((key) => MODULES[key].placement === "sortable");

/** A module's path: `/lebenslauf`, `/en/resume`, `/` and `/en` for Home. */
export function modulePath(key: ModuleKey, language: Language): string {
  const segments = [...(language === "de" ? [] : [language]), MODULES[key].slug[language]];
  return `/${segments.filter(Boolean).join("/")}`;
}
