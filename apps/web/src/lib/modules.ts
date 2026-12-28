/** Which modules the website can show, without Astro. */
import { FOOTER_MODULES, isLegalPage, type ModuleKey } from "@jg/content";
import { type Locale, moduleAlternates } from "../i18n/routes.ts";
import type { PublicNavigation, PublicResolved } from "./api/public/types.gen.ts";
import type { SitemapEntry } from "./seo.ts";

/**
 * The modules with a view in `src/views/`. Any other is a 404 and in no sitemap, even when the
 * navigation shows it, until its slice of phase 5 adds it here.
 */
export const MODULE_VIEWS: readonly ModuleKey[] = [
  "home",
  "jannegram",
  "resume",
  "quiz",
  "contact",
  "imprint",
  "privacy",
];

/** A module's path as if nothing were there; the navigation stays. */
export function withoutView({
  language,
  navigation,
  preview,
}: Extract<PublicResolved, { kind: "module" }>): Extract<PublicResolved, { kind: "not_found" }> {
  return { kind: "not_found", language, navigation, preview };
}

/** What the API resolved, or nothing where it names a module without a view. */
export function withViews(
  resolved: PublicResolved,
  views: readonly ModuleKey[] = MODULE_VIEWS,
): PublicResolved {
  if (resolved.kind !== "module" || views.includes(resolved.module)) return resolved;
  return withoutView(resolved);
}

/** Where the name on Home leads, unannounced: to the quiz, as soon as it has a view. */
export function quizPath(
  locale: Locale,
  views: readonly ModuleKey[] = MODULE_VIEWS,
): string | null {
  return views.includes("quiz") ? moduleAlternates("quiz")[locale] : null;
}

/** What the footer links, as long as it has a view: the published legal texts, then contact. */
export function footerModules(
  navigation: PublicNavigation,
  views: readonly ModuleKey[] = MODULE_VIEWS,
): ModuleKey[] {
  return FOOTER_MODULES.filter(
    (key) => views.includes(key) && (!isLegalPage(key) || navigation.legalPages.includes(key)),
  );
}

/**
 * Home, the visible module tabs and what the footer links, for the sitemap. A hidden tab is not
 * in the navigation, and neither is the quiz, which search engines should not find.
 */
export function moduleSitemap(
  navigation: PublicNavigation,
  views: readonly ModuleKey[] = MODULE_VIEWS,
): SitemapEntry[] {
  const shown = new Set<string>([
    ...navigation.entries.filter(({ kind }) => kind === "module").map(({ key }) => key),
    ...footerModules(navigation, views),
  ]);
  return views
    .filter((key) => key === "home" || shown.has(key))
    .map((key) => ({ alternates: moduleAlternates(key), lastModifiedAt: null }));
}
