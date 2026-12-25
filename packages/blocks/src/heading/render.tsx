import type { Language } from "@jg/content";
import { LABELS } from "../labels.ts";
import type { ResolvedHeadingBlock } from "./schema.ts";

const SIZE = { 2: "text-xl/7", 3: "text-lg/7", 4: "text-base/6" } as const;

/** With an anchor `#` in accent ink that appears on hover or focus. */
export function HeadingView({
  block,
  language,
}: {
  block: ResolvedHeadingBlock;
  language: Language;
}) {
  const Tag = `h${block.level}` as const;
  return (
    <Tag
      id={block.anchor}
      className={`group relative m-0 scroll-mt-8 normal-case ${SIZE[block.level]}`}
    >
      {block.text}
      <a
        href={`#${block.anchor}`}
        aria-label={LABELS[language].anchor}
        className="ml-2 text-accent-ink no-underline opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
      >
        #
      </a>
    </Tag>
  );
}
