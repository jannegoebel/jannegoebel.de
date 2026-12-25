export const SLUG_MAX_LENGTH = 80;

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
    // One hyphen per run, so a single one is all there is to trim at either end.
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  if (slug.length <= SLUG_MAX_LENGTH) return slug;
  const cut = slug.slice(0, SLUG_MAX_LENGTH + 1);
  const end = cut.lastIndexOf("-");
  return (end > 0 ? cut.slice(0, end) : cut.slice(0, SLUG_MAX_LENGTH)).replace(/-$/, "");
}
