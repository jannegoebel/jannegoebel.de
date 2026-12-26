import { type Language, type LegalPageKey, MODULES } from "@jg/content";
import { formatDate } from "../date.ts";
import { LABELS } from "../labels.ts";

/**
 * Imprint or privacy policy (design system: PageLegal): the title from the code, the day the text
 * is as of, and the text in the 80ch column. `html` is safe: `renderMarkdown` sanitized it.
 */
export function LegalView({
  page,
  effectiveDate,
  html,
  language,
}: {
  page: LegalPageKey;
  /** `2026-12-20`; null for a draft, which gets its day when it is published. */
  effectiveDate: string | null;
  html: string;
  language: Language;
}) {
  const labels = LABELS[language];
  return (
    <article className="flex w-full flex-col items-center">
      <div className="flex w-full max-w-[80ch] flex-col gap-4">
        <header>
          <h1 className="text-3xl">{MODULES[page].label[language]}</h1>
          <p className="text-xs">
            {labels.effectiveDate}:{" "}
            {effectiveDate === null ? (
              labels.notPublished
            ) : (
              <time dateTime={effectiveDate}>{formatDate(effectiveDate, language)}</time>
            )}
          </p>
        </header>
        <div className="jg-prose" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </article>
  );
}
