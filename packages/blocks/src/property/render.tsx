import type { Language, PropertyDisplay, SignalColor } from "@jg/content";
import { isExternal } from "../common.ts";
import { LinkButton } from "../link-button/render.tsx";
import type { ResolvedPropertyBlock } from "./schema.ts";

/** The dot of a status in its signal colour; red ones pulse. */
export const SIGNAL_DOT: Record<SignalColor, string> = {
  red: "bg-signal-red animate-pulse",
  "red-soft": "bg-signal-red-soft animate-pulse",
  green: "bg-signal-green",
  "green-soft": "bg-signal-green-soft",
  neutral: "bg-signal-neutral",
  muted: "bg-signal-muted",
};

/**
 * A property as the design system shows it, in the block and on tiles, strips and a subpage's head:
 * a select as status dot with label, a URL as link button, anything else as `name value`.
 */
export function PropertyValue({
  name,
  display,
  language,
  siteUrl,
}: {
  name: string;
  display: PropertyDisplay;
  language: Language;
  siteUrl: string;
}) {
  switch (display.kind) {
    case "status":
      return (
        <span className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`size-3 shrink-0 rounded-full ${SIGNAL_DOT[display.color]}`}
          />
          <span className="text-xs">{display.label}</span>
        </span>
      );
    case "link":
      return (
        <LinkButton
          label={name}
          url={display.url}
          external={isExternal(display.url, siteUrl)}
          language={language}
        />
      );
    case "text":
      return (
        <span className="inline-flex items-baseline gap-2 text-xs">
          <span className="opacity-75">{name}</span>
          <span>{display.text}</span>
        </span>
      );
  }
}

export function PropertyView({
  block,
  language,
  siteUrl,
}: {
  block: ResolvedPropertyBlock;
  language: Language;
  siteUrl: string;
}) {
  return (
    <PropertyValue
      name={block.name}
      display={block.display}
      language={language}
      siteUrl={siteUrl}
    />
  );
}
