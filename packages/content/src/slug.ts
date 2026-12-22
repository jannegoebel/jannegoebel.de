import { z } from "zod";
import type { Language } from "./localized.ts";
import { MODULE_KEYS, MODULES, type ModuleKey } from "./modules.ts";

export const SLUG_MAX_LENGTH = 80;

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

const TRANSLITERATIONS = [
  [/ä/g, "ae"],
  [/ö/g, "oe"],
  [/ü/g, "ue"],
  [/ß/g, "ss"],
] as const;

/**
 * A slug suggested from a title: `Über mich` → `ueber-mich`. Empty if the title has no letters or
 * digits; cut at a hyphen before `SLUG_MAX_LENGTH`.
 */
export function slugify(title: string): string {
  const transliterated = TRANSLITERATIONS.reduce(
    (text, [letter, replacement]) => text.replace(letter, replacement),
    title.toLowerCase(),
  );
  const slug = transliterated
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (slug.length <= SLUG_MAX_LENGTH) return slug;
  const cut = slug.slice(0, SLUG_MAX_LENGTH + 1);
  const end = cut.lastIndexOf("-");
  return (end > 0 ? cut.slice(0, end) : cut.slice(0, SLUG_MAX_LENGTH)).replace(/-+$/, "");
}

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
