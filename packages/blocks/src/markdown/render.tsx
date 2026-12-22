import type { ResolvedMarkdownBlock } from "./schema.ts";

/** The HTML is safe: `renderMarkdown` sanitized it. Its look is `.jg-prose` in blocks.css. */
export function MarkdownView({ block }: { block: ResolvedMarkdownBlock }) {
  return <div className="jg-prose" dangerouslySetInnerHTML={{ __html: block.html }} />;
}
