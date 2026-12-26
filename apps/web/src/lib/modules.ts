/** Which module tabs the website can show, without Astro. */
import type { ModuleKey } from "@jg/content";
import { moduleAlternates } from "../i18n/routes.ts";
import type { PublicNavigation, PublicResolved } from "./api/public/types.gen.ts";
import type { SitemapEntry } from "./seo.ts";

/**
 * The modules with a view in `src/views/`. Any other is a 404 and in no sitemap, even when the
 * navigation shows it, until its slice of phase 5 adds it here.
 */
export const MODULE_VIEWS: readonly ModuleKey[] = ["home"];

/** What the API resolved, or nothing where it names a module without a view. */
export function withViews(
  resolved: PublicResolved,
  views: readonly ModuleKey[] = MODULE_VIEWS,
): PublicResolved {
  if (resolved.kind !== "module" || views.includes(resolved.module)) return resolved;
  const { language, navigation, preview } = resolved;
  return { kind: "not_found", language, navigation, preview };
}

/**
 * Home and the visible module tabs for the sitemap. A hidden tab is not in the navigation, and
 * neither is the quiz, which search engines should not find.
 */
export function moduleSitemap(
  navigation: PublicNavigation,
  views: readonly ModuleKey[] = MODULE_VIEWS,
): SitemapEntry[] {
  const shown = new Set(
    navigation.entries.filter(({ kind }) => kind === "module").map(({ key }) => key),
  );
  return views
    .filter((key) => key === "home" || shown.has(key))
    .map((key) => ({ alternates: moduleAlternates(key), lastModifiedAt: null }));
}
