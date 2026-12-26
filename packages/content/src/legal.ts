import { z } from "zod";
import { missingFields } from "./completeness.ts";
import { type Language, LANGUAGES, localized } from "./localized.ts";
import { hasMarkdownImages } from "./markdown.ts";

/** Longer than a page's Markdown: a privacy policy is one text, not many blocks. */
export const LEGAL_TEXT_MAX_LENGTH = 50_000;

/** Markdown per language. A draft may hold anything; publishing needs both and no images. */
export const LegalContentSchema = localized(z.string().max(LEGAL_TEXT_MAX_LENGTH), {
  required: true,
});
export type LegalContent = z.infer<typeof LegalContentSchema>;

/**
 * What keeps a legal text from being published. `translation`: only the other language has text;
 * `image`: the text has an image, which legal texts cannot show.
 */
export type MissingLegalText = {
  language: Language;
  reason: "required" | "translation" | "image";
};

/** Empty languages, then languages with an image. */
export function missingLegalTexts(content: LegalContent): MissingLegalText[] {
  return [
    ...missingFields(LegalContentSchema, content).map(({ language, reason }) => ({
      language: language!,
      reason: reason as "required" | "translation",
    })),
    ...LANGUAGES.filter((language) => hasMarkdownImages(content[language])).map((language) => ({
      language,
      reason: "image" as const,
    })),
  ];
}
