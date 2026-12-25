import { z } from "zod";
import type { Language } from "./localized.ts";
import { MODULE_KEYS, MODULES, type ModuleKey } from "./modules.ts";

import { SLUG_MAX_LENGTH } from "./slugify.ts";

export { SLUG_MAX_LENGTH, slugify } from "./slugify.ts";

/** Lowercase letters, digits and single hyphens between them: `personal-v2`. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const SlugSchema = z.string().max(SLUG_MAX_LENGTH).regex(SLUG_PATTERN);

/** A slug in a draft: empty until it is set, which publishing then requires. */
export const DraftSlugSchema = z.union([z.literal(""), SlugSchema]);

/**
 * First path segments the website uses itself. Most of its other paths (`sitemap.xml`,
 * `robots.txt`, `_astro`, `.well-known`) cannot be slugs anyway.
 */
export const RESERVED_SLUGS = ["en", "dev", "health", "preview", "purge", "api"] as const;

export type SlugConflict = { kind: "reserved" } | { kind: "module"; module: ModuleKey };

/**
 * Whether the first path segment `slug` in `language` belongs to the website or a module. Clashes
 * between collections are the API's to find; this covers what is fixed in code.
 */
export function slugConflict(slug: string, language: Language): SlugConflict | null {
  if ((RESERVED_SLUGS as readonly string[]).includes(slug)) return { kind: "reserved" };
  const module = MODULE_KEYS.find((key) => MODULES[key].slug[language] === slug);
  return module ? { kind: "module", module } : null;
}
