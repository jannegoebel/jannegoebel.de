import type { Language } from "@jg/content";
import { BUTTON, BUTTON_ACCENT, LABEL } from "../button.ts";
import { Icon } from "../icons.tsx";
import { LABELS } from "../labels.ts";
import type { ResolvedLinkButtonBlock } from "./schema.ts";

/** A link to another host opens in a new tab, with an arrow and a word for screen readers. */
export function LinkButton({
  label,
  url,
  accent = false,
  external,
  language,
}: {
  label: string;
  url: string;
  accent?: boolean;
  external: boolean;
  language: Language;
}) {
  return (
    <a
      href={url}
      className={`self-start ${accent ? BUTTON_ACCENT : BUTTON}`}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      <span className={LABEL}>{label}</span>
      {external && (
        <>
          <Icon name="arrow-up-right" className="size-4 shrink-0" />
          <span className="sr-only">({LABELS[language].newTab})</span>
        </>
      )}
    </a>
  );
}

export function LinkButtonView({
  block,
  language,
}: {
  block: ResolvedLinkButtonBlock;
  language: Language;
}) {
  return (
    <LinkButton
      label={block.label}
      url={block.url}
      accent={block.style === "accent"}
      external={block.external}
      language={language}
    />
  );
}
