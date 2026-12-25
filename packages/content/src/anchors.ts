import type { Language } from "./localized.ts";
import { slugify } from "./slug.ts";

const FALLBACK: Record<Language, string> = { de: "abschnitt", en: "section" };

/**
 * Ids for the headings of one page in one language: from their text, unique with `-2`, `-3`.
 * Heading blocks and the headings in Markdown blocks share one, so no two anchors clash.
 */
export function createAnchors(language: Language): (text: string) => string {
  const used = new Set<string>();
  return (text) => {
    const base = slugify(text) || FALLBACK[language];
    let id = base;
    for (let count = 2; used.has(id); count++) id = `${base}-${count}`;
    used.add(id);
    return id;
  };
}
